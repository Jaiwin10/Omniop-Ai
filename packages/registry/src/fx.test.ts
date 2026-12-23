import { describe, expect, it } from 'vitest';
import { budgetInUsd, parseEcbDaily, ratesPerUsd } from './fx';

const ECB = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
  <Cube>
    <Cube time='2026-12-11'>
      <Cube currency='USD' rate='1.0820'/>
      <Cube currency='GBP' rate='0.83505'/>
      <Cube currency='INR' rate='100.0040'/>
    </Cube>
  </Cube>
</gesmes:Envelope>`;

const rates = {
  date: '2026-12-11',
  source: 'European Central Bank euro reference rates',
  perEur: { EUR: '1', USD: '1.0820', GBP: '0.83505', INR: '100.0040' },
};

describe('ECB reference rates', () => {
  it('reads the date and every rate, adding EUR itself', () => {
    expect(parseEcbDaily(ECB)).toEqual({
      date: '2026-12-11',
      perEur: { EUR: '1', USD: '1.0820', GBP: '0.83505', INR: '100.0040' },
    });
  });

  it('refuses a page without a date, without rates, or with a nonsense rate', () => {
    expect(parseEcbDaily('<html>maintenance</html>')).toBeNull();
    expect(parseEcbDaily("<Cube time='2026-12-11'></Cube>")).toBeNull();
    expect(
      parseEcbDaily("<Cube time='2026-12-11'><Cube currency='USD' rate='0'/></Cube>"),
    ).toBeNull();
  });
});

describe('budget in USD', () => {
  it('converts through the euro: INR 1,500 at 100.004 INR and 1.082 USD per euro', () => {
    expect(budgetInUsd({ amount: 1500, currency: 'INR' }, rates)).toEqual({
      amount: 1500,
      currency: 'INR',
      usd: '16.23',
      rate: '1 USD = 92.43 INR',
      rateDate: '2026-12-11',
      source: 'European Central Bank euro reference rates',
    });
  });

  it('needs no rate for a USD budget', () => {
    expect(budgetInUsd({ amount: 40, currency: 'USD' }, null)).toEqual({
      amount: 40,
      currency: 'USD',
      usd: '40.00',
      rate: null,
      rateDate: null,
      source: null,
    });
  });

  it('says nothing rather than guess when no rate is known', () => {
    expect(budgetInUsd({ amount: 1500, currency: 'INR' }, null)).toBeNull();
    expect(budgetInUsd({ amount: 10, currency: 'JPY' }, rates)).toBeNull();
  });
});

describe('rates per US dollar', () => {
  it('goes through the euro and keeps six decimals', () => {
    expect(ratesPerUsd(rates)).toEqual({
      USD: '1',
      EUR: '0.924214',
      GBP: '0.771765',
      INR: '92.425139',
    });
  });

  it('leaves out a currency without a rate, and gives nothing without a dollar rate', () => {
    expect(ratesPerUsd({ ...rates, perEur: { EUR: '1', USD: '1.0820' } })).toEqual({
      USD: '1',
      EUR: '0.924214',
    });
    expect(ratesPerUsd({ ...rates, perEur: { EUR: '1', INR: '100' } })).toBeNull();
    expect(ratesPerUsd(null)).toBeNull();
  });
});
