# Project Ledger

Project Ledger keeps a running record of what each project has agreed to pay, what has been paid, and which work is still open. A project can be a renovation, an event, or any other activity with payments to track.

## First version

| View | What it answers | What you can do |
| --- | --- | --- |
| Project overview | How much have I committed, paid, and still owe? Where is the money going? | Review balances by section, open a section, and log a payment. |
| Transactions | What did I pay, when, to whom, and by which method? | Search payments, filter by section or method, and correct or remove an entry. |
| Section | What is due here, how did the balance change, and what work is left? | Set the agreed amount, log payments, add dated work notes, and check off tasks. |

## Implementation

1. Create a browser-stored model for projects, sections, payments, notes, and tasks. A project has one currency and each section can have an agreed amount. Start the hosted ledger with an empty project.
2. Build the overview and navigation, including creating and switching projects and creating sections.
3. Build the transaction register and payment form. Calculate running section balances in date order and refresh all totals after edits.
4. Add section notes and a checklist. Verify that the project is usable on narrow screens and that changes survive a reload.

## Ledger rules

- Payments count toward total spending immediately. An unsettled agreement shows a pending balance, and the project due total covers sections with agreed amounts.
- A section shows an overpayment separately. Overpaying one section does not reduce what is due elsewhere.
- Notes and checklist items leave payment totals unchanged.
- Dates are entered by the user and amounts are stored as whole minor units. Each project uses a single currency.
