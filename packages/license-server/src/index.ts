import { config } from './config.js';
import { buildServer } from './server.js';

const bootstrap = async (): Promise<void> => {
  const app = await buildServer();
  app.listen(config.PORT, () => {
    console.info(`license-server listening on ${config.PORT}`);
  });
};

bootstrap().catch(error => {
  console.error('Failed to start license server', error);
  process.exitCode = 1;
});
