<img src="../../assets/icon.svg" width="96" height="96" alt="">

# Design Spec Export for Figma: вёрстка по Figma и автосверка с макетом

Плагин Figma **Design Spec Export** выгружает фрейм в `spec.json` (точные размеры, позиции, auto layout,
радиусы, цвета и токены переменных, тени, стили текста) и `reference@2x.png`. CLI открывает вашу страницу
в Playwright и сравнивает её с макетом: тексты, блоки, пиксели. Агент (Claude Code, Cursor и другие) верстает
по цифрам из `spec.json` и гоняет сверку, пока не получит `Result: OK`.

Без Figma MCP, REST API и Dev Mode: данные берутся из Plugin API, поэтому нет лимитов, токенов и платных мест.
Макет выгружается один раз и хранится в репозитории, сверять можно сколько угодно.

```
Figma ──(плагин Design Spec Export)──► design-specs/<задача>/<фрейм>/spec.json + reference@2x.png + check.json
                                                                  │
страница на localhost ──(npx design-spec-export check)──────────────┴──► отчёт + .check/compare.png
```

> **Статус: 0.1, ранняя версия.** CLI опубликован в npm ([`design-spec-export`](https://www.npmjs.com/package/design-spec-export)).
> Плагина в Figma Community пока нет, он ставится из исходников (ниже).

## Установка

**Claude Code**

```
/plugin marketplace add H8ER-ru/design-spec-export
/plugin install design-spec@design-spec-export
```

Затем в проекте: `/design-spec:setup`.

**Cursor, Codex и другие агенты**

```bash
npx design-spec-export init --cursor      # или --agents-md, --claude-md
npx playwright install chromium
```

`init` создаёт `design-specs/`, добавляет `design-specs/**/.check/` в `.gitignore` и кладёт правило для агента.

**Плагин Figma** (пока его нет в Figma Community):

```bash
git clone https://github.com/H8ER-ru/design-spec-export.git
cd design-spec-export && npm install && npm run build
```

Затем Figma Desktop → Plugins → Development → Import plugin from manifest… → `packages/figma-plugin/manifest.json`.

## Выгрузка макета

```bash
npx design-spec-export receive    # приёмник на localhost:4545, держите запущенным
```

В Figma: Plugins → Design Spec Export → номер задачи (`DEV-123`) и:

- **по ссылке**: вставьте ссылку на фрейм (правый клик → Copy link to selection) и нажмите **Export by link**.
  Выделять ничего не нужно, фрейм может быть на другой странице файла;
- **по выделению**: оставьте ссылку пустой, выделите фреймы и нажмите **Export selection**.

Плагин работает в том файле, где он открыт: ссылку из другого файла сначала откройте в Figma.
Без приёмника плагин скачает файлы в «Загрузки», их нужно разложить по папкам вручную.
Приёмник слушает только 127.0.0.1 и отклоняет запросы с веб-страниц (любой `Origin`, кроме плагина) и файлы больше 100 МБ.
Повторная выгрузка перезаписывает `spec.json` и картинку, `check.json` остаётся.

## Сверка

Заполните `url` в `check.json`, запустите dev-сервер и:

```bash
npx design-spec-export check design-specs/DEV-123                        # все фреймы задачи
npx design-spec-export check design-specs/DEV-123/main --url /pricing    # один фрейм
npx design-spec-export check 'https://www.figma.com/design/AbC/...?node-id=12-345'
npx design-spec-export find  'https://www.figma.com/design/AbC/...?node-id=12-345'   # где лежит фрейм
```

По ссылке ищется выгруженный фрейм с тем же `node-id` и `fileKey`; если ссылка ведёт на слой внутри фрейма,
сверяется весь фрейм.

Что проверяется:

- **Тексты**: каждый текстовый слой ищется на странице по содержимому, сравниваются font-size, font-weight,
  line-height, letter-spacing, color, font-family, uppercase и положение во фрейме.
- **Блоки**: слои из `map` (или элементы с `data-figma="<слой>"`): размеры, позиция, padding, gap, радиус,
  фон, обводка, тень.
- **Пиксели**: доля отличающихся пикселей и `compare.png` (макет | страница | разница).

В отчёте значения идут как «на странице → в макете». Код выхода: `0` совпадает, `1` есть расхождения, `2` ошибка.
Результаты пишутся в `<фрейм>/.check/`.

Ширина окна берётся из ширины фрейма, плотность 2x, при ширине меньше 768 включается мобильный user agent.
Базовый адрес: `--base-url`, затем `DESIGN_BASE_URL`, затем `http://localhost:3000`.
Папка макетов: `--dir`, затем `DESIGN_SPECS_DIR`, затем `./design-specs`.

## check.json

Все поля описаны в [README](../../README.md#checkjson) и в схеме
[`check.schema.json`](../../packages/spec-schema/check.schema.json); редакторы подсказывают их автоматически.

Динамические данные (имена, цены, даты) на странице отличаются от макета: такие тексты попадут в «not on the page»,
а пиксельный diff вырастет. Такие места сверяйте через `map`, добавляйте слои в `ignore` и поднимайте `threshold`.

Компонент без страницы удобнее сверять в Storybook:
`"url": "http://localhost:6006/iframe.html?id=<story>&viewMode=story"`, `"selector": "#storybook-root"`.
