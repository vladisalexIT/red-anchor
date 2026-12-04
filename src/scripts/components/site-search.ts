interface SearchEntry {
  title: string;
  description: string;
  url: string;
}
export function initSiteSearch(): void {
  const root = document.querySelector<HTMLElement>('[data-site-search]');
  if (!root) return;
  const form = root.querySelector<HTMLFormElement>('form');
  const field = root.querySelector<HTMLInputElement>('input[name="q"]');
  const results = root.querySelector<HTMLElement>('[data-search-results]');
  const status = root.querySelector<HTMLElement>('[data-search-status]');
  if (!form || !field || !results || !status) return;
  let entries: SearchEntry[] | undefined;
  let revision = 0;
  const normalize = (value: string): string => value.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const search = async (): Promise<void> => {
    const current = ++revision;
    const query = field.value.trim().slice(0, 160);
    const url = new URL(location.href);
    if (query) {
      url.searchParams.set('q', query);
    } else {
      url.searchParams.delete('q');
    }
    history.replaceState(null, '', `${url.pathname}${url.search}`);
    results.replaceChildren();
    if (query.length < 2) {
      status.textContent = 'Введите не менее двух символов.';
      return;
    }
    status.textContent = 'Ищем…';
    root.setAttribute('aria-busy', 'true');
    try {
      if (!entries) {
        const response = await fetch('/search-index.json', {
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error();
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error();
        entries = data.filter((item): item is SearchEntry =>
          Boolean(
            item &&
            typeof item.title === 'string' &&
            typeof item.description === 'string' &&
            typeof item.url === 'string' &&
            item.url.startsWith('/') &&
            !item.url.startsWith('//') &&
            !item.url.includes('\\'),
          ),
        );
      }
      if (revision !== current) return;
      const terms = normalize(query).split(/\s+/);
      const matches = entries.filter((item) =>
        terms.every((term) => normalize(`${item.title} ${item.description}`).includes(term)),
      );
      status.textContent = matches.length
        ? `Найдено разделов: ${matches.length}`
        : 'Ничего не найдено. Измените запрос или свяжитесь с отделом продаж.';
      matches.forEach((item) => {
        const row = document.createElement('li');
        row.className = 'content-page__card';
        const title = document.createElement('h2');
        const link = document.createElement('a');
        link.href = item.url;
        link.textContent = item.title;
        title.append(link);
        const description = document.createElement('p');
        description.textContent = item.description;
        row.append(title, description);
        results.append(row);
      });
    } catch {
      if (revision === current)
        status.textContent = 'Поиск временно недоступен. Повторите попытку.';
    } finally {
      if (revision === current) root.removeAttribute('aria-busy');
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void search();
  });
  field.value = new URL(location.href).searchParams.get('q')?.slice(0, 160) || '';
  if (field.value) void search();
}
