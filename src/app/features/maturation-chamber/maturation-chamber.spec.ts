import { TestBed } from '@angular/core/testing';

import { MaturationChamber } from './maturation-chamber';

describe('MaturationChamber', () => {
  let service: MaturationChamber;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MaturationChamber);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
