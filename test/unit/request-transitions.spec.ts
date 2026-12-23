import { describe, expect, it } from 'vitest';
import { TRANSITIONS } from '../../src/service-requests/request-transitions.js';
import { RequestStatus } from '../../src/service-requests/service-request.entity.js';

describe('request transitions', () => {
  it('allows exactly these status changes', () => {
    expect(TRANSITIONS).toEqual({
      accept: { from: 'PENDING', to: 'ACCEPTED' },
      complete: { from: 'ACCEPTED', to: 'COMPLETED' },
      cancel: { from: 'PENDING', to: 'CANCELLED' },
    });
  });

  it('gives completed and cancelled requests no way out', () => {
    const origins = Object.values(TRANSITIONS).map(({ from }) => from as RequestStatus);
    expect(origins).not.toContain(RequestStatus.Completed);
    expect(origins).not.toContain(RequestStatus.Cancelled);
  });
});
