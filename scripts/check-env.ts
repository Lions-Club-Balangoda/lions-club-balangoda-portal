import { validateEnvironment } from '../src/lib/env-validation.ts';

function main() {
  const result = validateEnvironment(process.env);

  console.log(`[env:check] Target environment: ${result.environment}`);

  for (const item of result.info) {
    console.log(`[INFO] (${item.code}) ${item.message}`);
  }

  for (const warning of result.warnings) {
    const scope = warning.variable ? `${warning.variable}: ` : '';
    console.warn(`[WARN] (${warning.code}) ${scope}${warning.message}`);
  }

  for (const error of result.errors) {
    const scope = error.variable ? `${error.variable}: ` : '';
    console.error(`[ERROR] (${error.code}) ${scope}${error.message}`);
  }

  if (!result.valid) {
    console.error(
      `[env:check] Failed with ${result.errors.length} blocking error(s) and ${result.warnings.length} warning(s).`
    );
    process.exit(1);
  }

  console.log(
    `[env:check] Passed with 0 blocking errors and ${result.warnings.length} warning(s).`
  );
}

main();
