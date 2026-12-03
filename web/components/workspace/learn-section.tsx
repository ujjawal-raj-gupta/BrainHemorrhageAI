"use client";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { LEARN_ACCORDION } from "@/content/explainers";

export function LearnSection() {
  return (
    <section id="learn" className="scroll-mt-28 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-6 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div>
          <h2 className="text-3xl">Methods and Terms</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            What the models do, what each number measures, and where it comes from.
          </p>
        </div>
        <Accordion type="single" collapsible className="w-full border-t border-border">
          {LEARN_ACCORDION.map((item) => (
            <AccordionItem key={item.id} value={item.id}>
              <AccordionTrigger>{item.title}</AccordionTrigger>
              <AccordionContent>
                <p className="prose-measure leading-relaxed text-muted-foreground">{item.body}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
