import { createApp, loadServerListings } from './app';

const port = 4174;

const listings = await loadServerListings();

createApp({ useOpenAI: Boolean(process.env.OPENAI_API_KEY), listings }).listen(port, '127.0.0.1', () => {
  console.log(`Property agent API running on http://127.0.0.1:${port}`);
  console.log(`Loaded ${listings.length} indexed listing${listings.length === 1 ? '' : 's'}.`);
});
