// Russian localization rules based on templates/rules_en.js.
// Every regex pattern (left-hand side) and helper call (tr(), trUi()) is preserved identically.
function ruPlural(n, one, few, many) {
  const abs = Math.abs(Number(n)) % 100;
  const n1 = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (n1 > 1 && n1 < 5) return few;
  if (n1 === 1) return one;
  return many;
}

function ruCupsLeft(n, free, lower) {
  const k = Number(n);
  const verb = (k % 10 === 1 && k % 100 !== 11) ? (lower ? 'осталась' : 'Осталась') : (lower ? 'осталось' : 'Осталось');
  const adj = free ? `${ruPlural(k, 'бесплатная', 'бесплатные', 'бесплатных')} ` : '';
  const noun = ruPlural(k, 'чашка', 'чашки', 'чашек');
  return `${verb} ${k} ${adj}${noun} на сегодня.`;
}

function trMoneyTip(rest) {
  let out = 'Наличные на руках.';
  const dm = rest.match(/Casino debt \$(\d+)\./);
  if (dm) out += ` Долг казино: $${dm[1]}.`;
  const cleaned = rest.replace(/Casino debt \$\d+\./, '').trim();
  const bm = cleaned.match(/(.+?) \(\$(\d+)\) due (today|tomorrow|in \d+ days?)\./);
  if (bm) {
    const bName = tr(bm[1].trim());
    const n = bm[3].replace(/^in\s+|\s+days?$/g, '');
    const w = bm[3] === 'today' ? 'сегодня' : bm[3] === 'tomorrow' ? 'завтра' : `через ${n} ${ruPlural(n, 'день', 'дня', 'дней')}`;
    out += ` ${bName} ($${bm[2]}) — срок ${w}.`;
  }
  return out;
}

const DYNAMIC_RULES = [
  [/^Wedding fund\s+(.+)$/, (_, rest) => `Свадебный фонд ${rest}`],
  [/^Nights she wants him\s+(.+)$/, (_, rest) => `Ночи, когда она хочет его ${rest}`],
  [/^Ready to try\s+(.+)$/, (_, rest) => `Готова попробовать ${rest}`],
  [/^Stage (\d+) · (\d+) days?$/, (_, n, d) => `Этап ${n} · ${d} ${ruPlural(d, 'день', 'дня', 'дней')}`],
  [/^Stage (\d+)$/, (_, n) => `Этап ${n}`],
  [/^All variants · (\d+) \/ (\d+) · (\d+%)$/, (_, h, t, p) => `Все варианты · ${h} / ${t} · ${p}`],
  [/^Gallery · (\d+%) · var (\d+%)$/, (_, a, b) => `Галерея · ${a} · вар. ${b}`],
  [/^Gallery · (\d+%)$/, (_, a) => `Галерея · ${a}`],
  [/^Story · (\d+)$/, (_, n) => `Сюжет · ${n}`],
  [/^Day (\d+) · today$/, (_, n) => `День ${n} · сегодня`],
  [/^Fertile (\d+)( · today)?$/, (_, n, td) => `Фертильные ${n}${td ? ' · сегодня' : ''}`],
  [/^Day (\d+),\s*(.+?)\s*·\s*\$(.+)$/, (_, d, sl, m) => `День ${d}, ${tr(sl)} · $${m}`],
  [/^Day (\d+),\s*(.+)$/, (_, d, sl) => `День ${d}, ${tr(sl)}`],
  [/^Day (\d+) begins\.$/, (_, d) => `День ${d} начинается.`],
  [/^Day (\d+)$/, (_, d) => `День ${d}`],
  [/^(Today|Day \d+) · (.+)$/, (_, dp, sp) => `${dp === 'Today' ? 'Сегодня' : dp.replace(/^Day /, 'День ')} · ${trUi(sp)}`],
  [/^(.+) · Day (\d+)$/, (_, cap, d) => `${trUi(cap)} · День ${d}`],
  [/^(.+)'s cycle$/, (_, name) => `Цикл: ${name}`],
  [/^(\d+) of (\d+) parts of the day left\.$/, (_, a, b) => `${Number(a) % 10 === 1 && Number(a) % 100 !== 11 ? 'Осталась' : 'Осталось'} ${a} из ${b} ${Number(b) === 1 ? 'части' : 'частей'} дня.`],
  [/^Cash on hand\.(.+)$/, (_, rest) => trMoneyTip(rest)],
  [/^(\d+) open tasks?$/, (_, n) => `${n} ${ruPlural(n, 'открытая задача', 'открытые задачи', 'открытых задач')}`],
  [/^Show done \((\d+)\)$/, (_, n) => `Показать выполненные (${n})`],
  [/^Hide done \((\d+)\)$/, (_, n) => `Скрыть выполненные (${n})`],
  [/^Happened (\d+) times in a row$/, (_, n) => `Произошло ${n} ${ruPlural(n, 'раз', 'раза', 'раз')} подряд`],
  [/^\+(\d+) earlier$/, (_, n) => `+${n} ранее`],
  [/^Add \$(\d+)$/, (_, n) => `Добавить $${n}`],
  [/^Restore (\d+) energy$/, (_, n) => `Восстановить ${n} энергии`],
  [/^A shift as a (.+?)\. \$(\d+), and you are tired\.$/, (_, job, pay) => `Смена (${tr(job)}). $${pay}, и ты устал.`],
  [/^You now work as a (.+?)\.$/, (_, job) => `Теперь твоя работа: ${tr(job)}.`],
  [/^You quit your job as a (.+?)\.$/, (_, job) => `Ты уволился с работы (${tr(job)}).`],
  [/^(.+?) \$(\d+) — due (today|tomorrow|in \d+ days?)( · you're short)?$/, (_, item, amt, when, short) => {
    const n = when.replace(/^in\s+|\s+days?$/gi, '');
    const w = when === 'today' ? 'сегодня' : when === 'tomorrow' ? 'завтра' : `через ${n} ${ruPlural(n, 'день', 'дня', 'дней')}`;
    return `${tr(item)} $${amt} — срок ${w}${short ? ' · не хватает' : ''}`;
  }],
  [/^Ask (.+?) to set up her hotel date\. You need \$(\d+) for the room\.$/, (_, name, amt) => `Попросить, чтобы ${name} организовала свидание в отеле. На номер нужно $${amt}.`],
  [/^Ask (.+?) to set up her hotel date\.$/, (_, name) => `Попросить, чтобы ${name} организовала свидание в отеле.`],
  [/^Ask (.+?) to go on a date with another man$/, (_, name) => `Попросить, чтобы ${name} сходила на свидание с другим мужчиной`],
  [/^You need \$(\d+) for the room\.$/, (_, amt) => `На номер нужно $${amt}.`],
  [/^End the day\. Restores (\d+) energy \(30 \+ 5 per part of the day left\)\. What you had left carries over\.$/, (_, tot) => `Закончить день. Восстанавливает ${tot} энергии (30 + 5 за каждую оставшуюся часть дня). Остаток переносится.`],
  [/^You go to bed early\. The extra hours help \(\+(\d+)\)\.$/, (_, n) => `Ты ложишься спать пораньше. Лишние часы помогают (+${n}).`],
  [/^(.+?) Staff drinks are free — (\d+) left today\.$/, (_, base, left) => `${trUi(base)} Напитки для персонала бесплатны — на сегодня осталось ${left}.`],
  [/^(.+?) You've had your free ones today\.$/, (_, base) => `${trUi(base)} На сегодня бесплатные уже закончились.`],
  [/^On the house\. You feel a bit more awake\. (\d+) free cups? left today\.$/, (_, left) => `За счёт заведения. Ты чувствуешь себя бодрее. ${ruCupsLeft(left, true)}`],
  [/^Restores 10 energy\. (\d+) free cups? left today\.$/, (_, left) => `Восстанавливает 10 энергии. ${ruCupsLeft(left, true)}`],
  [/^Home brew\. You feel a bit more awake\. (\d+) cups? left today\.$/, (_, left) => `Домашний кофе. Ты чувствуешь себя бодрее. ${ruCupsLeft(left, false)}`],
  [/^Coffee machine: (\d+) free cups? left today\.$/, (_, left) => `Кофеварка: ${ruCupsLeft(left, true, true)}`],
  [/^He will lend up to \$5000\. You owe \$(\d+)\.$/, (_, owed) => `Он даёт в долг до $5000. Ты должен $${owed}.`],
  [/^A walk is free \(park\)\. Coffee is \$(\d+)\. Dinner is \$(\d+)\.(.*?) She decides\.$/, (_, cafe, din, coast) => `Прогулка бесплатна (парк). Кофе — $${cafe}. Ужин — $${din}.${coast ? ' ' + trUi(coast.trim()) : ''} Выбирает она.`],
  [/^A walk around the block with the baby is free\. Coffee with the pram is \$(\d+)\.(.*?) She decides\.$/, (_, cafe, coast) => `Прогулка с ребёнком вокруг дома бесплатна. Кофе с коляской — $${cafe}.${coast ? ' ' + trUi(coast.trim()) : ''} Выбирает она.`],
  [/^Dinner is \$(\d+)\.(.*?) She decides\.$/, (_, din, coast) => `Ужин — $${din}.${coast ? ' ' + trUi(coast.trim()) : ''} Выбирает она.`],
  [/^Beach is \$(\d+) when it's clear\.$/, (_, b) => `Пляж стоит $${b}, когда ясно.`],
  [/^Three small ones, in a paper bag\. \((\d+) now\.\)$/, (_, n) => `Три маленьких, в бумажном пакете. (Теперь: ${n}.)`],
  [/^Three, normal size, in a paper bag\. \((\d+) now\.\)$/, (_, n) => `Три, обычного размера, в бумажном пакете. (Теперь: ${n}.)`],
  [/^A small pack\. Four doses\. \((\d+) now\.\)$/, (_, n) => `Небольшая упаковка. Четыре дозы. (Теперь: ${n}.)`],
  [/^A paper cone of something that still smells like a garden\. \((\d+) now\.\)$/, (_, n) => `Бумажный кулёк с чем-то, что всё ещё пахнет садом. (Теперь: ${n}.)`],
  [/^Dinner\. Somewhere with a table\. \(\$(\d+)\)$/, (_, m) => `Ужин. Где-нибудь за столиком. ($${m})`],
  [/^The beach\. Bus out of town — you, me, and (.+?)\. \(\$(\d+)\)$/, (_, a, m) => `Пляж. Автобус за город — ты, я и ${a}. ($${m})`],
  [/^The beach\. Bus out of town\. \(\$(\d+)\)$/, (_, m) => `Пляж. Автобус за город. ($${m})`],
  [/^Coffee with the pram\. \(\$(\d+)\)$/, (_, m) => `Кофе с коляской. ($${m})`],
  [/^Coffee\. I'll get it\. \(\$(\d+)\)$/, (_, m) => `Кофе. Я угощаю. ($${m})`],
  [/^You still owe me \$(\d+)\. I remember\. (.+)$/, (_, d, v) => `Ты всё ещё должен мне $${d}. Я помню. ${v}`],
  [/^You're at the ceiling — \$(\d+)\. Pay something down if you want more\. (.+)$/, (_, max, v) => `Ты упёрся в потолок — $${max}. Сначала погаси часть долга, если хочешь ещё. ${v}`],
  [/^How much of the \$(\d+)\? (.+)$/, (_, d, v) => `Сколько из $${d}? ${v}`],
  [/^Clear it \(\$(\d+)\)\.$/, (_, d) => `Погасить полностью ($${d}).`],
  [/^You owe \$(\d+)\. I can go up to \$(\d+) total\. What for\? (.+)$/, (_, d, max, v) => `Ты должен $${d}. Всего могу дать до $${max}. Зачем тебе? ${v}`],
  [/^I lend\. Up to \$(\d+)\. Wedding, tables — I don't lecture\. What for\? (.+)$/, (_, max, v) => `Я даю в долг. До $${max}. Свадьба, столы — я не читаю нотаций. Зачем тебе? ${v}`],
  [/^Borrow \$(\d+)\.$/, (_, n) => `Взять в долг $${n}.`],
  [/^Borrow the rest \(\$(\d+)\)\.$/, (_, n) => `Взять остаток ($${n}).`],
  [/^Borrow \$(\d+) \(what's left\)\.$/, (_, n) => `Взять $${n} (то, что осталось).`],
  [/^You owe \$(\d+)\. Talk to (.+?) about it — or repay the boss\.$/, (_, d, a) => `Ты должен $${d}. Пора поговорить — пусть ${a} знает, или верни деньги боссу.`],
  [/^You owe \$(\d+)\. Save and repay him\. (.+?) is buying time her way\.$/, (_, d, a) => `Ты должен $${d}. Копи и отдавай долг. ${a} выигрывает время по-своему.`],
  [/^You owe \$(\d+)\. Repay the casino boss\.$/, (_, d) => `Ты должен $${d}. Верни долг боссу казино.`],
  [/^Still carrying \$(\d+)\. I can stretch you further — up to \$(\d+)\. (.+)$/, (_, d, max, v) => `За тобой всё ещё $${d}. Могу накинуть ещё — до $${max}. ${v}`],
  [/^I need to tell you something\. I borrowed money from the casino\. \$(\d+)\.$/, (_, d) => `Мне нужно тебе кое-что сказать. Я занял деньги у казино. $${d}.`],
  [/^Yes\. I still owe him \$(\d+)\.$/, (_, d) => `Да. Я всё ещё должен ему $${d}.`],
  [/^Ten days\. You still owe me \$(\d+)\. (.+)$/, (_, d, v) => `Прошло десять дней. Ты всё ещё должен мне $${d}. ${v}`],
  [/^\$(\d+) online\. Next-day delivery\. Use the desk\.$/, (_, p) => `$${p} онлайн. Доставка на следующий день. Закажи за столом.`],
  [/^\$(\d+)\. Next-day delivery\. Discreet packaging, the site says\.$/, (_, p) => `$${p}. Доставка на следующий день. На сайте обещают неприметную упаковку.`],
  [/^We can't afford a baby right now\. More than \$(\d+), then he can come over\.$/, (_, f) => `Мы сейчас не можем позволить себе ребёнка. Будет больше $${f} — тогда он сможет прийти.`],
  [/^Save more than \$(\d+) before you try on a fertile day\.$/, (_, f) => `Накопи больше $${f}, прежде чем пробовать в фертильный день.`],
  [/^Fertile days, nothing between you — once you have more than \$(\d+) again\.$/, (_, f) => `Фертильные дни, без презерватива — когда у тебя снова будет больше $${f}.`],
  [/^More than \$(\d+)\. She won't risk a fertile day without a cushion\.$/, (_, f) => `Больше $${f}. Она не рискнёт пробовать в фертильный день без финансовой подушки.`],
  [/^Rent is due tomorrow \(\$(\d+)\)\. Keep that on top of the ring\.$/, (_, r) => `Завтра платить за аренду ($${r}). Отложи это сверх цены кольца.`],
  [/^A proper ring\. \$(\d+) — it'll take a while\. The day before rent, keep the rent on top or buying it cleans you out\.$/, (_, r) => `Настоящее кольцо. $${r} — придётся подкопить. За день до аренды оставь деньги на жильё сверху, иначе покупка оставит тебя на мели.`],
  [/^\$(\d+) for the wedding\. Cake, church, the rest\.$/, (_, w) => `$${w} на свадьбу. Торт, церковь, всё остальное.`],
  [/^The hall, the dress, the night that followed\. \$(\d+)\.$/, (_, w) => `Зал, платье и та самая ночь после. $${w}.`],
  [/^You went out\. (.+?) You came back\. The flat is the same flat\.$/, (_, w) => `Ты вышел из дома. ${trUi(w)} Вернулся. Квартира осталась прежней.`],
  [/^You went out with Mara\. (.+?) She went home\. You did too\.$/, (_, w) => `Ты погулял с Марой. ${trUi(w)} Она пошла домой. Ты тоже.`],
  [/^(\d+) days here$/, (_, d) => `${d} ${ruPlural(d, 'день', 'дня', 'дней')} здесь`],
  [/^(\d+) days$/, (_, d) => `${d} ${ruPlural(d, 'день', 'дня', 'дней')}`],
  [/^due in (\d+) days?$/i, (_, d) => `срок через ${d} ${ruPlural(d, 'день', 'дня', 'дней')}`],
  [/^in (\d+) days?$/, (_, d) => `через ${d} ${ruPlural(d, 'день', 'дня', 'дней')}`],
  [/^done day (\d+)$/i, (_, d) => `сделано в день ${d}`],
  [/^day (\d+)$/, (_, d) => `день ${d}`],
  [/^(.+) \(closed\)$/, (_, n) => `${tr(n)} (закрыто)`],
  [/^(.+) is closed\.$/, (_, n) => `${tr(n)} — закрыто.`],
  [/^(.+) You work here\.$/, (_, tip) => `${tr(tip)} Ты здесь работаешь.`],
  [/^(.+) \(Not enough of the day left\.\)$/, (_, desc) => `${tr(desc)} (Осталось слишком мало времени до конца дня.)`],
  [/^Talk to (.+)$/, (_, n) => `Поговорить: ${tr(n)}`],
  [/^Conversation with (.+)$/, (_, n) => `Разговор: ${tr(n)}`],
  [/^From (.+)$/, (_, n) => `От: ${tr(n)}`],
  [/^Voice memo from (.+)$/, (_, n) => `Голосовое сообщение: ${tr(n)}`],
  [/^New message from (.+)$/, (_, n) => `Новое сообщение — ${tr(n)}`],
  [/^Saved to slot (.+)\.$/, (_, s) => `Сохранено в слот ${s}.`],
  [/^Imported day (\d+) into slot (.+)\.$/, (_, d, sl) => `День ${d} импортирован в слот ${sl}.`],
  [/^Imported save into slot (.+)\.$/, (_, sl) => `Сохранение импортировано в слот ${sl}.`],
  [/^Exported (.+)\.$/, (_, s) => `Экспортировано: ${s}.`],
  [/^Installed (.+)\. Reload to apply\.$/, (_, s) => `Установлено: ${s}. Перезагрузи, чтобы применить.`],
  [/^Remove “(.+)”\?$/, (_, s) => `Удалить «${s}»?`],
  [/^Missing mod ([^@]+)@([^\s]+)\.$/, (_, id, v) => `Отсутствует мод ${id}@${v}.`],
  [/^([^.\n]+?) was ([^\s,]+), now ([^\s]+)\.$/, (_, id, a, b) => `${id}: было ${a}, стало ${b}.`],
  [/^Extra mod ([^@]+)@([^\s]+)\.$/, (_, id, v) => `Лишний мод ${id}@${v}.`],
  [/^(\d+) installed · (\d+) on(.*)$/, (_, a, b, rest) => `Установлено: ${a} · вкл.: ${b}${rest ? rest.replace('with errors', 'с ошибками') : ''}`],
  [/^Casino debt \$(.+)\.$/, (_, d) => `Долг казино: $${d}.`],
  [/^Borrowed \$(.+) from the casino\. Owed: \$(.+)\.$/, (_, n, o) => `Взято в долг у казино: $${n}. Осталось отдать: $${o}.`],
  [/^Repaid \$(.+) to the casino\.(?: Still owed: \$(.+)\.| Debt cleared\.)?$/, (_, n, o) => `Возвращено казино: $${n}.${o ? ` Осталось отдать: $${o}.` : ' Долг погашен.'}`],
  [/^Still owed: \$(.+)\.$/, (_, o) => `Осталось отдать: $${o}.`],
  [/^Bet \$(\d+) · doubled$/, (_, n) => `Ставка $${n} · удвоена`],
  [/^Bet \$(\d+) \((\d+)\)$/, (_, n, k) => `Ставка $${n} (${k})`],
  [/^Bet \$(\d+)$/, (_, n) => `Ставка $${n}`],
  [/^\$(\d+) on (.+?) · spinning…$/, (_, bet, wager) => `$${bet} на ${trUi(wager)} · крутится…`],
  [/^(.+?) pays (\d+:\d+)(?: \(([^)]+)\))?$/, (_, w, odds, k) => `${/^\d+$/.test(w) ? w : trUi(w)} — выплата ${odds}${k ? ` (${k})` : ''}`],
  [/^Blackjack table: you win \$(.+)\.$/, (_, n) => `Стол блэкджека: ты выиграл $${n}.`],
  [/^Blackjack table: you lose \$(.+)\.$/, (_, n) => `Стол блэкджека: ты проиграл $${n}.`],
  [/^Blackjack! Paid 3:2 \(\+\$(.+)\)\.$/, (_, n) => `Блэкджек! Выплата 3:2 (+$${n}).`],
  [/^Dealer busts \((.+)\)\. You win \$(.+)\.$/, (_, d, b) => `У дилера перебор (${d}). Ты выиграл $${b}.`],
  [/^You win \$(.+)\.$/, (_, b) => `Ты выиграл $${b}.`],
  [/^Dealer (.+) beats your (.+)\.$/, (_, d, p) => `Дилер (${d}) обыгрывает твои ${p}.`],
  [/^Bust at (.+)\.$/, (_, v) => `Перебор (${v}).`],
  [/^Roulette: you win \$(.+)\.$/, (_, n) => `Рулетка: ты выиграл $${n}.`],
  [/^Roulette: you lose \$(.+)\.$/, (_, n) => `Рулетка: ты проиграл $${n}.`],
  [/^(\d+) (red|black|green) — you win \$(.+)\.$/, (_, num, col, amt) => `${num} ${col === 'red' ? 'красное' : col === 'black' ? 'чёрное' : 'зелёное'} — ты выиграл $${amt}.`],
  [/^(\d+) (red|black|green) — house wins\.$/, (_, num, col) => `${num} ${col === 'red' ? 'красное' : col === 'black' ? 'чёрное' : 'зелёное'} — казино выигрывает.`],
  [/^Number (\d+) · 35:1$/, (_, n) => `Число ${n} · 35:1`],
  [/^Task done: (.+)$/, (_, t) => `Задача выполнена: ${tr(t.replace(/\.$/, ''))}.`],
  [/^Nothing to do but wait (\d+) more days\.$/, (_, n) => `Остаётся только подождать ещё ${n} ${ruPlural(n, 'день', 'дня', 'дней')}.`],
  [/^Paused while (.+) is going on\.$/, (_, t) => `На паузе, пока идёт: ${tr(t)}.`],
  [/^(.+) paid: \$(.+)\.$/, (_, b, a) => `${tr(b)} — оплачено: $${a}.`],
  [/^You could not pay the (.+) \(\$(.+)\)\.$/, (_, b, a) => `Ты не смог оплатить счёт (${tr(b)}, $${a}).`],
];

const FRAGMENT_RULES = [
  [/Talk to \{?anna\}? about the porn before she brings it up herself\./g, 'Поговори с ней о порно, пока {anna} сама не завела об этом разговор.'],
  [/Be home with \{?anna\}?\. She's ready to talk about your fantasy\./g, 'Останься дома — {anna} готова поговорить о твоей фантазии.'],
  [/Be home with \{?anna\}?\. She's made up her mind about what to do\./g, 'Побудь дома — {anna} уже решила, что делать дальше.'],
  [/Be home with \{?anna\}? in the afternoon or evening — she has something to tell you\./g, 'Будь дома днём или вечером — {anna} хочет тебе кое-что сказать.'],
  [/Ask \{?anna\}? to set up her hotel date\./g, 'Попроси, чтобы {anna} организовала свидание в отеле.'],
  [/Ask \{?anna\}? to meet him at the hotel again\./g, 'Попроси, чтобы {anna} снова встретилась с ним в отеле.'],
  [/Ask \{?anna\}? to meet him at the hotel a third time\./g, 'Попроси, чтобы {anna} встретилась с ним в отеле в третий раз.'],
  [/\{?anna\}? wants an engagement ring before she sleeps with him again, though you can still ask and try to talk her into going anyway\./g, '{anna} хочет помолвочное кольцо, прежде чем снова переспит с ним — хотя ты всё равно можешь попросить и попробовать уговорить её.'],
  [/Ask \{?anna\}? to invite him over to the flat\./g, 'Попроси, чтобы {anna} пригласила его к вам в квартиру.'],
  [/Ask \{?anna\}? to bring him home again\./g, 'Попроси, чтобы {anna} снова привела его домой.'],
  [/Ask \{?anna\}? to spend another night with him here at the flat\./g, 'Попроси, чтобы {anna} провела с ним ещё одну ночь здесь, в квартире.'],
  [/Ask \{?anna\}? to invite him over\. Tonight he'll take a photo of her for you\./g, 'Попроси, чтобы {anna} позвала его к вам. Сегодня вечером он сделает её фото для тебя.'],
  [/Ask \{?anna\}? to invite him over — or wait for her to bring it up herself\./g, 'Попроси, чтобы {anna} пригласила его к вам — или дождись, пока она сама заговорит об этом.'],
  [/Ask \{?anna\}? to invite him over whenever you want\./g, 'Проси, чтобы {anna} приглашала его к вам, когда захочешь.'],
  [/Ask \{?anna\}? to invite Mara over\./g, 'Попроси, чтобы {anna} позвала к вам Мару.'],
  [/Ask \{?anna\}? to have him over/g, 'Попроси, чтобы {anna} позвала его к вам'],
  [/When she runs through the rules, she'll offer to have Mara sit with you in the study — say yes\./g, 'Когда она будет перечислять правила, то предложит, чтобы Мара посидела с тобой в кабинете — соглашайся.'],
  [/This is the arrangement now — ask \{?anna\}? to have him over, or invite Mara, whenever you like\./g, 'Теперь у вас такой уговор — проси, чтобы {anna} звала его к вам, или приглашай Мару, когда пожелаешь.'],
  [/She needs a regular condom — or birth control from the drugstore\./g, 'Ей нужен обычный презерватив — или противозачаточные из аптеки.'],
  [/She needs a regular condom from the drugstore\./g, 'Ей нужен обычный презерватив из аптеки.'],
  [/She might do it here — changing rooms\./g, 'Она может сделать это прямо здесь — в раздевалке.'],
  [/Take her to the beach on a clear day, then ask her there\./g, 'Своди её на пляж в ясный день и спроси там.'],
  [/You need \$(\d+) for the room\./g, (_, amt) => `На номер нужно $${amt}.`],
  [/Make her dinner\. rub her feet\./gi, 'Приготовить ей ужин. помассировать ей ноги.'],
  [/Make her dinner\./gi, 'Приготовить ей ужин.'],
  [/rub her feet\./gi, 'помассировать ей ноги.'],
  [/This save used a different modding model\./g, 'В этом сохранении использовалась другая модель модов.'],
  [/Missing mod ([^@]+?)@([^\s]+?)\.(?=\s|$)/g, (_, id, v) => `Отсутствует мод ${id}@${v}.`],
  [/Extra mod ([^@]+?)@([^\s]+?)\.(?=\s|$)/g, (_, id, v) => `Лишний мод ${id}@${v}.`],
  [/([^.\n]+?) was ([^\s,]+), now ([^\s]+?)\.(?=\s|$)/g, (_, id, a, b) => `${id}: было ${a}, стало ${b}.`],
];
