module.exports = {
  apps: [
    {
      name: 'akunting',
      script: 'server.js',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        HOST: process.env.HOST || '0.0.0.0',
        PORT: process.env.PORT || '3014',
        SESSION_SECRET: process.env.SESSION_SECRET || '',
      },
    },
  ],
};
