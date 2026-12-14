import './models/index.js';

import app from './app.js';
import { config } from './config/env.js';
import { sequelize } from './config/database.js';
import { startEmailVerificationCleanup } from './services/emailVerificationCleanup.js';

const PORT = config.port;

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('[database]: MySQL connection has been established successfully.');

    startEmailVerificationCleanup();

    // Uncomment for production 
    // Schema sync is opt-in. Use migrations (npm run db:migrate) normally.
    // Set DB_SYNC=true only once to create tables on an empty database.
    if (process.env.DB_SYNC === 'true') {
      await sequelize.sync({ alter: true });
      console.log('[server]: Database models synchronized.');
    }

    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
      console.log(`[server]: Server is running in ${config.nodeEnv} mode at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('[server]: Unable to connect to the database:', error);
    process.exit(1);
  }
}

startServer();
