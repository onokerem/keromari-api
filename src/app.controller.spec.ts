import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('Content reads', () => {
  it('exposes quote history independently of the latest quote', async () => {
    const quotes = [{ text: 'latest' }, { text: 'older' }];
    const service = { getQuoteHistory: jest.fn().mockResolvedValue(quotes), getLatestQuote: jest.fn().mockResolvedValue(quotes[0]) };
    const controller = new AppController(service as unknown as AppService);
    expect(await controller.getQuoteHistory()).toEqual(quotes);
    expect(await controller.getQuote()).toEqual(quotes[0]);
  });
});
