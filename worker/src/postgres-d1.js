const camelCaseColumns = new Set([
  'accountId',
  'accessToken',
  'accessTokenExpiresAt',
  'backupCodes',
  'banExpires',
  'banReason',
  'createdAt',
  'displayUsername',
  'emailVerified',
  'expiresAt',
  'failedVerificationCount',
  'forcePasswordReset',
  'idToken',
  'impersonatedBy',
  'ipAddress',
  'lockedUntil',
  'providerId',
  'refreshToken',
  'refreshTokenExpiresAt',
  'twoFactorEnabled',
  'twoFactorVerified',
  'updatedAt',
  'userAgent',
  'userId',
]);

function normalizeRows(rows, fields) {
  const numericFields = new Set(
    fields
      .filter((field) => field.dataTypeID === 20 || field.dataTypeID === 1700)
      .map((field) => field.name),
  );
  return rows.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      numericFields.has(key) && typeof value === 'string' && Number.isSafeInteger(Number(value))
        ? Number(value)
        : value,
    ]),
  ));
}

export function translateSql(sql) {
  let translated = '';
  let parameterIndex = 0;
  let state = 'normal';

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const next = sql[index + 1];

    if (state === 'single' || state === 'double') {
      translated += character;
      if (character === (state === 'single' ? "'" : '"')) {
        if (next === character) {
          translated += next;
          index += 1;
        } else {
          state = 'normal';
        }
      } else if (character === '\\' && state === 'single' && next) {
        translated += next;
        index += 1;
      }
      continue;
    }

    if (state === 'line-comment') {
      translated += character;
      if (character === '\n') state = 'normal';
      continue;
    }

    if (state === 'block-comment') {
      translated += character;
      if (character === '*' && next === '/') {
        translated += next;
        index += 1;
        state = 'normal';
      }
      continue;
    }

    if (character === "'") {
      state = 'single';
      translated += character;
    } else if (character === '"') {
      state = 'double';
      translated += character;
    } else if (character === '-' && next === '-') {
      state = 'line-comment';
      translated += '--';
      index += 1;
    } else if (character === '/' && next === '*') {
      state = 'block-comment';
      translated += '/*';
      index += 1;
    } else if (/[A-Za-z_]/.test(character)) {
      let end = index + 1;
      while (end < sql.length && /[A-Za-z0-9_]/.test(sql[end])) end += 1;
      const identifier = sql.slice(index, end);
      translated += camelCaseColumns.has(identifier) ? `"${identifier}"` : identifier;
      index = end - 1;
    } else if (character === '?') {
      parameterIndex += 1;
      translated += `$${parameterIndex}`;
    } else {
      translated += character;
    }
  }

  if (/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(translated)) {
    translated = translated.replace(/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i, 'INSERT INTO');
    translated = translated.trim().replace(/;$/, '');
    translated += ' ON CONFLICT DO NOTHING';
  }

  return translated;
}

function createStatement(pool, sql) {
  const query = translateSql(sql);
  let values = [];
  const statement = {
    bind(...parameters) {
      values = /^\s*UPDATE\s+"user"\s+SET\s+banned\s*=\s*\?/i.test(sql)
        ? parameters.map((value, index) => (
          index === 0 && (value === 0 || value === 1) ? Boolean(value) : value
        ))
        : parameters;
      return statement;
    },
    async first(client = pool) {
      const result = await client.query(query, values);
      return normalizeRows(result.rows, result.fields)[0] ?? null;
    },
    async all(client = pool) {
      const result = await client.query(query, values);
      return { results: normalizeRows(result.rows, result.fields) };
    },
    async run(client = pool) {
      const result = await client.query(query, values);
      return { meta: { changes: result.rowCount ?? 0 } };
    },
    async execute(client) {
      const result = await client.query(query, values);
      return { meta: { changes: result.rowCount ?? 0 }, results: normalizeRows(result.rows, result.fields) };
    },
  };
  return statement;
}

export function createPostgresDatabase(pool) {
  return {
    pool,
    prepare(sql) {
      return createStatement(pool, sql);
    },
    async batch(statements) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const results = [];
        for (const statement of statements) {
          results.push(await statement.execute(client));
        }
        await client.query('COMMIT');
        return results;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          console.error('PostgreSQL batch rollback failed.', rollbackError);
        }
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
