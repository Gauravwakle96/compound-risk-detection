import { createApp } from './app.js';
import { getDb } from './db/db.js';

const db = getDb();
const app = createApp({ db });
const port = Number(process.env.PORT) || 3000;

app.listen(port, '0.0.0.0', () => {
  console.log(`Compound Risk Monitor server listening on port ${port}`);
});
