import { expect, it } from 'vitest';
import { TRANSITIONS } from '../../src/service-requests/request-transitions.js';

it('allows exactly these status changes', () => {
  expect(TRANSITIONS).toEqual({
    accept: { from: 'PENDING', to: 'ACCEPTED' },
    complete: { from: 'ACCEPTED', to: 'COMPLETED' },
    cancel: { from: 'PENDING', to: 'CANCELLED' },
  });
});
