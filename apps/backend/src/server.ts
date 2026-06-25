import app from './app';
import { config } from './config';

const PORT = config.port;

app.listen(PORT, () => {
  console.log(`
  ╔════════════════════════════════════════════════╗
  ║  PDM Backend Server                            ║
  ║  Running on: http://localhost:${PORT}             ║
  ║  Environment: ${config.nodeEnv.padEnd(30)}║
  ╚════════════════════════════════════════════════╝
  `);
});
