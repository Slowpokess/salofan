'use client'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

const FAQ_ITEMS = [
  {
    q: 'Що таке Сало.fun?',
    a: 'Український лончпад мемкоїнів за зразком pump.fun: будь-хто може створити токен за 30 секунд, а торгівля йде по bonding curve — ціна росте разом з купівлями. Проєкт зроблено українськими розробниками для української спільноти.',
  },
  {
    q: 'Як працює крива ціни?',
    a: 'У кожного токена 1 млрд одиниць. Ціна визначається співвідношенням резервів SOL і токенів: купівлі піднімають ціну, продажі опускають. Коли крива набирає 85 SOL, токен "закінчує" криву і вважається таким, що мігрував на DEX.',
  },
  {
    q: 'Це реальні гроші?',
    a: 'Ні. Це демо-прототип: SOL тут віртуальні, гаманець емулюється, а всі угоди зберігаються в базі даних. Для реального запуску потрібна інтеграція з блокчейном Solana, смарт-контракт bonding curve та юридичний комплаєнс.',
  },
  {
    q: 'Яка комісія платформи?',
    a: 'Демо-модель передбачає 1% комісії з кожної угоди — так само, як у класичних лончпадах. У демо-режимі комісія просто враховуються у математиці кривої.',
  },
  {
    q: 'Як створити свій токен?',
    a: 'Натисни "Створити токен", вигадай назву й тікер — і токен одразу опиниться в ленті. Далі качай криву: чим більше купівель, тим вищі ціна й капіталізація.',
  },
  {
    q: 'Хто торгує на платформі?',
    a: 'У демо-режимі ринок оживляє симулятор: боти здійснюють угоди кожні кілька секунд, щоб графіки рухалися в реальному часі. Твоя угода теж одразу зявиться в live-стрічці.',
  },
]

export function FaqSection() {
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-12">
      <h2 className="font-display mb-2 text-center text-2xl font-bold">
        Часті питання
      </h2>
      <p className="mb-6 text-center text-sm text-muted-foreground">
        Все, що треба знати про криву, градацію і демо-режим
      </p>
      <Accordion type="single" collapsible className="w-full">
        {FAQ_ITEMS.map((item, i) => (
          <AccordionItem key={i} value={`item-${i}`} className="border-border">
            <AccordionTrigger className="text-left text-sm sm:text-base hover:text-primary hover:no-underline">
              {item.q}
            </AccordionTrigger>
            <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
              {item.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <div className="mt-6 rounded-xl border border-amber-400/30 bg-amber-400/5 px-4 py-3 text-xs leading-relaxed text-amber-200/90">
        Увага: Сало.fun — демонстраційний проєкт. Мемкоїни — високоризиковий
        клас активів, і навіть у реальному режимі ти можеш втратити всі
        вкладені кошти. Нічого тут не є фінансовою порадою.
      </div>
    </section>
  )
}
