import { tr } from "../i18n/index.js";

/** Carte standard d'un fil de machine qui n'a pas été déposée chez nokker.ai : elle ne se décide que sur la machine. */
export function decideOnMachineText(name: string | null): string {
  return name ? tr("Decide this from the machine {0}", name) : tr("Decide this from the machine");
}

export function DecideOnMachine({ name }: { name: string | null }) {
  return (
    <div className="bubble-body" data-decide-on-machine>
      <p className="notify-text">{decideOnMachineText(name)}</p>
    </div>
  );
}
