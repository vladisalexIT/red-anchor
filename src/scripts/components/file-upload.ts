const DEFAULT_MAX_SIZE = 10 * 1024 * 1024;
function formatFileSize(size: number): string {
  if (size < 1024) return `${size} Б`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} КБ`;
  return `${(size / (1024 * 1024)).toFixed(1)} МБ`;
}
function isFileAccepted(file: File, accept: string): boolean {
  const rules = accept
    .toLowerCase()
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return (
    rules.length === 0 ||
    rules.some((rule) =>
      rule.startsWith('.')
        ? name.endsWith(rule)
        : rule.endsWith('/*')
          ? type.startsWith(rule.slice(0, -1))
          : type === rule,
    )
  );
}
export function initFileUploads(): void {
  document.querySelectorAll<HTMLElement>('[data-file-upload]').forEach((root) => {
    if (root.dataset.uploadInitialized === 'true') return;
    const input = root.querySelector<HTMLInputElement>('.file-upload__input');
    const dropzone = root.querySelector<HTMLElement>('.file-upload__dropzone');
    const list = root.querySelector<HTMLElement>('[data-file-list]');
    const error = root.querySelector<HTMLElement>('[data-file-error]');
    if (!input || !dropzone || !list) return;
    root.dataset.uploadInitialized = 'true';
    if (error) error.setAttribute('aria-live', 'polite');
    const notify = (): void => {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const clear = (): void => {
      input.value = '';
      input.setCustomValidity('');
      input.removeAttribute('aria-invalid');
      list.replaceChildren();
      root.classList.remove('has-file', 'is-invalid', 'is-dragover');
      if (error) error.textContent = '';
    };
    const fail = (message: string): void => {
      clear();
      input.setCustomValidity(message);
      input.setAttribute('aria-invalid', 'true');
      root.classList.add('is-invalid');
      if (error) error.textContent = message;
      notify();
    };
    const handle = (file: File | undefined, dropped = false): void => {
      list.replaceChildren();
      root.classList.remove('has-file', 'is-invalid');
      input.setCustomValidity('');
      input.removeAttribute('aria-invalid');
      if (error) error.textContent = '';
      if (!file) {
        clear();
        notify();
        return;
      }
      const configured = Number(root.dataset.maxSize);
      const limit = Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MAX_SIZE;
      if (!isFileAccepted(file, input.accept)) {
        fail('Формат файла не поддерживается.');
        return;
      }
      if (file.size === 0) {
        fail('Файл пуст. Выберите другой файл.');
        return;
      }
      if (file.size > limit) {
        fail(`Файл слишком большой. Максимальный размер: ${formatFileSize(limit)}.`);
        return;
      }
      if (dropped) {
        try {
          const transfer = new DataTransfer();
          transfer.items.add(file);
          input.files = transfer.files;
          if (input.files?.[0]?.name !== file.name || input.files?.[0]?.size !== file.size)
            throw new Error();
        } catch {
          fail('Не удалось прикрепить файл. Выберите его кнопкой загрузки.');
          return;
        }
      }
      const row = document.createElement('div');
      row.className = 'file-upload__file';
      const name = document.createElement('span');
      name.className = 'file-upload__file-name';
      name.textContent = file.name;
      name.title = file.name;
      const size = document.createElement('span');
      size.className = 'file-upload__file-size';
      size.textContent = formatFileSize(file.size);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'file-upload__remove';
      remove.textContent = 'Удалить';
      remove.setAttribute('aria-label', `Удалить файл ${file.name}`);
      remove.addEventListener('click', () => {
        clear();
        notify();
        input.focus();
      });
      row.append(name, size, remove);
      list.append(row);
      root.classList.add('has-file');
      notify();
    };
    input.addEventListener('change', () => handle(input.files?.[0]));
    input.form?.addEventListener('reset', () => {
      clear();
    });
    let dragDepth = 0;
    dropzone.addEventListener('dragenter', (event) => {
      event.preventDefault();
      dragDepth += 1;
      root.classList.add('is-dragover');
    });
    dropzone.addEventListener('dragover', (event) => {
      event.preventDefault();
    });
    dropzone.addEventListener('dragleave', (event) => {
      event.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) root.classList.remove('is-dragover');
    });
    dropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      dragDepth = 0;
      root.classList.remove('is-dragover');
      if ((event.dataTransfer?.files.length ?? 0) > 1) {
        fail('Прикрепите один файл.');
        return;
      }
      handle(event.dataTransfer?.files[0], true);
    });
  });
}
