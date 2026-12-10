import app from './app.js';

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`Compound Risk Monitor server listening on port ${port}`);
});
