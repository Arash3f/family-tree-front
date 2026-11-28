import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import buttonStyles from "@/components/ui/Button.module.css";
import styles from "./CallToAction.module.css";

const guideCta = `${buttonStyles.base} ${buttonStyles.lg} ${buttonStyles.primary}`;

/** Introduces ChatGPT / MCP access and sends readers to the setup guide. */
export async function McpTeaser() {
  const t = await getTranslations("mcpTeaser");
  const headingId = "mcp-teaser-title";

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.panel}>
        <div className={styles.glow} aria-hidden />
        <div className={styles.body}>
          <h2 id={headingId} className={styles.title}>
            {t("title")}
          </h2>
          <p className={styles.support}>{t("body")}</p>
        </div>
        <div className={styles.actions}>
          <Link className={guideCta} href="/guides/family-tree-mcp-chatgpt">
            {t("cta")}
          </Link>
        </div>
      </div>
    </section>
  );
}
