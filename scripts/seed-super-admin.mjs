import { seedSuperAdmin } from './super-admin-seeder.js';

try {
  const result = await seedSuperAdmin(process.env);
  console.log(`Super Admin ${result.action}: ${result.email} (${result.role}).`);
  console.log(result.note);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Super Admin seeding failed.');
  process.exitCode = 1;
}
