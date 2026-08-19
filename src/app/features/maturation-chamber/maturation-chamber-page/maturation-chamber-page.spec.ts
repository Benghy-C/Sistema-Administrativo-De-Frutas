import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MaturationChamberPage } from './maturation-chamber-page';

describe('MaturationChamberPage', () => {
  let component: MaturationChamberPage;
  let fixture: ComponentFixture<MaturationChamberPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MaturationChamberPage],
    }).compileComponents();

    fixture = TestBed.createComponent(MaturationChamberPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
