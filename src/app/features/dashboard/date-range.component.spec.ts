import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DateRange } from '../../core/api/models';
import { TODAY } from '../../core/time/today';
import { translocoTesting } from '../../testing';
import { DateRangeComponent } from './date-range.component';

@Component({
  imports: [DateRangeComponent],
  template: `<app-date-range [value]="range()" (valueChange)="range.set($event)" />`,
})
class HostComponent {
  readonly range = signal<DateRange | undefined>(undefined);
}

function setup(initial?: DateRange) {
  TestBed.configureTestingModule({
    imports: [HostComponent, translocoTesting()],
    providers: [{ provide: TODAY, useValue: () => new Date(2026, 10, 22, 15, 30) }],
  });
  const fixture = TestBed.createComponent(HostComponent);
  if (initial) fixture.componentInstance.range.set(initial);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (testId: string) => {
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!.click();
    fixture.detectChanges();
  };
  return { fixture, el, host: fixture.componentInstance, click };
}

const pressed = (el: HTMLElement) =>
  Array.from(el.querySelectorAll<HTMLButtonElement>('[aria-pressed="true"]')).map((b) =>
    b.getAttribute('data-testid'),
  );

describe('DateRangeComponent', () => {
  it('defaults to the last 30 days including today when no value is given', () => {
    const { host, el } = setup();
    expect(host.range()).toEqual({ from: '2026-10-24', to: '2026-11-22' });
    expect(pressed(el)).toEqual(['preset-30d']);
  });

  it.each([
    ['7d', { from: '2026-11-16', to: '2026-11-22' }],
    ['30d', { from: '2026-10-24', to: '2026-11-22' }],
    ['90d', { from: '2026-08-25', to: '2026-11-22' }],
    ['1y', { from: '2025-11-23', to: '2026-11-22' }],
  ])('preset %s uses the browser local date', (preset, expected) => {
    const { host, click } = setup({ from: '2000-01-01', to: '2000-01-02' });
    click(`preset-${preset}`);
    expect(host.range()).toEqual(expected);
  });

  const start = (el: HTMLElement) =>
    el.querySelector<HTMLInputElement>('[data-testid="range-start"]');
  const end = (el: HTMLElement) => el.querySelector<HTMLInputElement>('[data-testid="range-end"]');

  it('shows the custom date fields for a value that matches no preset', () => {
    const { el } = setup({ from: '2026-01-01', to: '2026-02-01' });
    expect(pressed(el)).toEqual(['preset-custom']);
    expect(start(el)!.value).toBe('2026-01-01');
    expect(end(el)!.value).toBe('2026-02-01');
    expect(start(el)!.type).toBe('date');
  });

  it('hides the custom date fields when a preset is active', () => {
    const { el } = setup({ from: '2026-11-16', to: '2026-11-22' });
    expect(pressed(el)).toEqual(['preset-7d']);
    expect(start(el)).toBeNull();
  });

  it('keeps the current range and shows the date fields when choosing custom', () => {
    const { host, el, click } = setup({ from: '2026-11-16', to: '2026-11-22' });
    click('preset-custom');
    expect(host.range()).toEqual({ from: '2026-11-16', to: '2026-11-22' });
    expect(start(el)!.value).toBe('2026-11-16');
    expect(pressed(el)).toEqual(['preset-custom']);
  });

  it('limits the native fields to 1900..2200 and labels them', () => {
    const { el, click } = setup({ from: '2026-11-16', to: '2026-11-22' });
    click('preset-custom');
    expect(start(el)!.min).toBe('1900-01-01');
    expect(end(el)!.max).toBe('2200-12-31');
    expect(start(el)!.getAttribute('aria-label')).toBeTruthy();
  });

  /** Il campo nativo espone sempre il valore ISO (yyyy-mm-dd). */
  const pick = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('change'));
  };

  it('emits the ISO range (no UTC shift) once both custom dates are valid', () => {
    const { host, el, fixture, click } = setup({ from: '2026-11-16', to: '2026-11-22' });
    click('preset-custom');
    pick(start(el)!, '2026-01-02');
    fixture.detectChanges();
    pick(end(el)!, '2026-01-20');
    fixture.detectChanges();
    expect(host.range()).toEqual({ from: '2026-01-02', to: '2026-01-20' });
    expect(pressed(el)).toEqual(['preset-custom']);
  });

  it('changing only the start keeps the end and applies the new range', () => {
    const { host, el, fixture, click } = setup({ from: '2026-11-16', to: '2026-11-22' });
    click('preset-custom');
    pick(start(el)!, '2026-11-01');
    fixture.detectChanges();
    expect(host.range()).toEqual({ from: '2026-11-01', to: '2026-11-22' });
  });

  it('does not emit a range whose end precedes its start', () => {
    const { host, el, click } = setup({ from: '2026-11-16', to: '2026-11-22' });
    click('preset-custom');
    pick(start(el)!, '2026-12-25');
    pick(end(el)!, '2026-12-20');
    expect(host.range()).toEqual({ from: '2026-11-16', to: '2026-11-22' });
  });

  it('does not emit dates outside 1900..2200 or a cleared field', () => {
    const { host, el, click } = setup({ from: '2026-11-16', to: '2026-11-22' });
    click('preset-custom');
    pick(start(el)!, '1850-01-01');
    pick(end(el)!, '2026-01-01');
    expect(host.range()).toEqual({ from: '2026-11-16', to: '2026-11-22' });
    pick(start(el)!, '');
    expect(host.range()).toEqual({ from: '2026-11-16', to: '2026-11-22' });
  });
});
