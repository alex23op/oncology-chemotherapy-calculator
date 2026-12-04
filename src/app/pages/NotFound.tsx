import { useTranslation } from "react-i18next";

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-4xl font-bold mb-4 text-foreground">{t("notFound.title", "404 - Page Not Found")}</h1>
        <p className="text-xl text-muted-foreground mb-4">{t("notFound.subtitle", "The page you are looking for does not exist")}</p>
        <a href="#/" className="text-primary hover:underline">
          {t("notFound.backHome", "Back to Home")}
        </a>
      </div>
    </div>
  );
}
