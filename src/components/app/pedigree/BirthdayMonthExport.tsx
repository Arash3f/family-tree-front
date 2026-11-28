"use client";

import type { Person } from "@/lib/auth/types";
import { formatLocaleDigits } from "@/lib/localeDigits";
import { resolvePersonPhotoUrl } from "@/lib/media";
import { personDisplayName } from "@/lib/pedigree/layout";
import styles from "./BirthdayMonthExport.module.css";

export type BirthdayExportEntry = {
  person: Person;
  month: number;
  day: number;
};

export type BirthdayExportCell = {
  day: number | null;
  hits: BirthdayExportEntry[];
};

type Props = {
  title: string;
  monthTitle: string;
  listHeading: string;
  emptyLabel: string;
  weekLabels: string[];
  cells: BirthdayExportCell[];
  entries: BirthdayExportEntry[];
  isFa: boolean;
  locale: string;
  formatMonthDay: (month: number, day: number) => string;
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2);
  return `${parts[0]!.slice(0, 1)}${parts[1]!.slice(0, 1)}`;
}

function Avatar({ person }: { person: Person }) {
  const photo = resolvePersonPhotoUrl(person.photo_url);
  const label = initials(personDisplayName(person));
  const gender =
    person.gender === "female"
      ? styles.female
      : person.gender === "male"
        ? styles.male
        : null;
  return (
    <span
      className={[styles.avatar, gender].filter(Boolean).join(" ")}
      data-initials={label}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" />
      ) : (
        label
      )}
    </span>
  );
}

/** Off-screen layout captured as the birthday-month PNG. */
export function BirthdayMonthExport({
  title,
  monthTitle,
  listHeading,
  emptyLabel,
  weekLabels,
  cells,
  entries,
  isFa,
  locale,
  formatMonthDay,
}: Props) {
  return (
    <div
      className={styles.root}
      dir={isFa ? "rtl" : "ltr"}
      lang={locale}
      data-birthday-export="1"
    >
      <header className={styles.header}>
        <p className={styles.eyebrow}>{title}</p>
        <h1 className={styles.month}>{monthTitle}</h1>
      </header>

      <div className={styles.weekRow} aria-hidden>
        {weekLabels.map((label, index) => (
          <span key={`wd-${index}`} className={styles.weekDay}>
            {label}
          </span>
        ))}
      </div>

      <div className={styles.grid}>
        {cells.map((cell, index) => {
          if (cell.day == null) {
            return <div key={`empty-${index}`} className={styles.cellEmpty} />;
          }
          const hasBirthday = cell.hits.length > 0;
          const lead = cell.hits[0];
          return (
            <div
              key={`day-${cell.day}`}
              className={[styles.cell, hasBirthday ? styles.cellBirthday : null]
                .filter(Boolean)
                .join(" ")}
            >
              <span className={styles.cellDay}>
                {formatLocaleDigits(cell.day, locale)}
              </span>
              {hasBirthday && lead ? (
                <span className={styles.cellMark}>
                  <Avatar person={lead.person} />
                  {cell.hits.length > 1 ? (
                    <span className={styles.cellCount}>
                      {formatLocaleDigits(cell.hits.length, locale)}
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className={styles.cellMarkSpacer} aria-hidden />
              )}
            </div>
          );
        })}
      </div>

      <section className={styles.listSection}>
        <h2 className={styles.listHeading}>{listHeading}</h2>
        {entries.length === 0 ? (
          <p className={styles.empty}>{emptyLabel}</p>
        ) : (
          <ul className={styles.list}>
            {entries.map((entry) => (
              <li key={entry.person.id} className={styles.listItem}>
                <Avatar person={entry.person} />
                <span className={styles.personText}>
                  <span className={styles.personName}>
                    {personDisplayName(entry.person)}
                  </span>
                  <span className={styles.personMeta}>
                    {formatLocaleDigits(
                      formatMonthDay(entry.month, entry.day),
                      locale,
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
