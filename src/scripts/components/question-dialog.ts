import { sendRequest } from '../lib/request';
export function initQuestionDialog(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-question-dialog]');
  const form = dialog?.querySelector<HTMLFormElement>('form');
  const status = dialog?.querySelector<HTMLElement>('[data-question-status]');
  const submit = form?.querySelector<HTMLButtonElement>('[type="submit"]');
  if (!dialog || !form || !status || !submit) return;
  document.querySelectorAll<HTMLElement>('[data-question-open]').forEach((button) => {
    button.hidden = false;
  });
  let trigger: HTMLElement | null = null;
  let revision = 0;
  document.addEventListener('click', (event) => {
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-question-open]')
        : null;
    if (!target) return;
    event.preventDefault();
    if (dialog.open) return;
    trigger = target;
    status.hidden = true;
    dialog.showModal();
    document.body.classList.add('has-dialog-open');
  });
  dialog.querySelector('[data-question-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) document.body.classList.remove('has-dialog-open');
    revision += 1;
    form.removeAttribute('aria-busy');
    form.reset();
    status.hidden = true;
    trigger?.focus();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.hasAttribute('aria-busy') || !form.reportValidity()) return;
    const submission = ++revision;
    form.setAttribute('aria-busy', 'true');
    submit.disabled = true;
    status.hidden = false;
    status.textContent = 'Отправляем…';
    try {
      const result = await sendRequest('question', new FormData(form));
      if (revision !== submission || !dialog.open) return;
      status.textContent = result.demo
        ? 'Демонстрационный режим: данные проверены, но никуда не отправлены.'
        : `Вопрос № ${result.requestId} отправлен.`;
      form.reset();
      status.focus();
    } catch (error) {
      if (revision !== submission || !dialog.open) return;
      status.textContent = error instanceof Error ? error.message : 'Не удалось отправить вопрос.';
    } finally {
      if (revision === submission && dialog.open) {
        form.removeAttribute('aria-busy');
        form.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  });
}
