import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App.jsx';

describe('client skeleton', () => {
  it('renders Compound Risk Monitor heading', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Compound Risk Monitor');
  });
});
