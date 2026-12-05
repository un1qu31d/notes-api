// PM2 process for the droplet: `pm2 startOrReload ecosystem.config.cjs`.
// PORT and DATABASE_URL come from .env in this folder, loaded by ConfigModule.
module.exports = {
  apps: [
    {
      name: 'notes-api',
      script: 'dist/main.js',
      cwd: __dirname,
      env: { NODE_ENV: 'production' },
    },
  ],
};
