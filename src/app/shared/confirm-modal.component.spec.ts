import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { translocoTesting } from '../testing';
import { ConfirmModalComponent } from './confirm-modal.component';
import itJson from '../../../public/i18n/it.json';

@Component({
  imports: [ConfirmModalComponent],
  template: `<app-confirm-modal
    title="dashboard.delete.title"
    message="dashboard.delete.message"
    confirm="dashboard.list.delete"
  />`,
})
class HostComponent {
  readonly modal = viewChild.required(ConfirmModalComponent);
}

function setup() {
  TestBed.configureTestingModule({ imports: [HostComponent, translocoTesting()] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const dialog = el.querySelector('dialog')!;
  const button = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;
  return { fixture, el, dialog, button, modal: fixture.componentInstance.modal() };
}

describe('ConfirmModalComponent', () => {
  it('is closed until asked, then shows the translated texts', () => {
    const { dialog, modal } = setup();
    expect(dialog.open).toBe(false);
    void modal.ask();
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain(itJson.dashboard.delete.title);
    expect(dialog.textContent).toContain(itJson.dashboard.delete.message);
    expect(dialog.textContent).toContain(itJson.common.cancel);
  });

  it('resolves true on confirm and closes', async () => {
    const { dialog, modal, button } = setup();
    const answer = modal.ask();
    button('confirm-ok').click();
    await expect(answer).resolves.toBe(true);
    expect(dialog.open).toBe(false);
  });

  it('resolves false on cancel', async () => {
    const { modal, button } = setup();
    const answer = modal.ask();
    button('confirm-cancel').click();
    await expect(answer).resolves.toBe(false);
  });

  it('resolves false on Escape (cancel event) and on a backdrop click', async () => {
    const { dialog, modal } = setup();
    const first = modal.ask();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    await expect(first).resolves.toBe(false);

    const second = modal.ask();
    dialog.click();
    await expect(second).resolves.toBe(false);
  });

  it('gives focus back to the element that opened it', async () => {
    const { el, modal, button } = setup();
    const opener = document.createElement('button');
    el.appendChild(opener);
    opener.focus();
    const answer = modal.ask();
    button('confirm-cancel').click();
    await answer;
    expect(document.activeElement).toBe(opener);
  });

  it('resolves false when the dialog is closed natively (no hanging promise)', async () => {
    const { dialog, modal } = setup();
    const answer = modal.ask();
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new Event('close'));
    await expect(answer).resolves.toBe(false);
  });

  it('Escape keydown resolves false and is default-prevented', async () => {
    const { dialog, modal } = setup();
    const answer = modal.ask();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    dialog.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    await expect(answer).resolves.toBe(false);
    expect(dialog.open).toBe(false);
  });
});
