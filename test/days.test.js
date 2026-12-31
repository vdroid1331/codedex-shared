const assert = require('node:assert');
const test = require('node:test');

const { startOfDay, TIME_ZONE, toDay, toTimeText } = require('codedex-shared/contracts');

test('days begin at midnight in India', () => {
    assert.deepStrictEqual(['2026-12-31T18:29:59.999Z', '2026-12-31T18:30:00Z'].map(time => toDay(new Date(time))), ['2026-12-31', '2027-01-01']);
    assert.strictEqual(startOfDay('2027-01-01').toISOString(), '2026-12-31T18:30:00.000Z');
    assert.strictEqual(toDay(startOfDay('2028-02-29')), '2028-02-29');
    assert.strictEqual(toTimeText(new Date('2026-12-31T20:05:59Z')), '2027-01-01 01:35 IST');
    // The same as what the browser and MongoDB know about this time zone
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
    for(let time = Date.UTC(2026, 0, 1); time < Date.UTC(2028, 0, 1); time += 7 * 3600 * 1000) assert.strictEqual(toDay(time), day.format(time));
});
