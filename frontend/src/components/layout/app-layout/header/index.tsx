import LanguageSwitcher from "@/components/shared/header/language-switcher";
import NotificationDropdown from "@/components/shared/header/notification-dropdown";
import ThemeToggleButton from "@/components/shared/header/theme-toggler";
import UserDropdown from "@/components/shared/header/user-dropdown";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { useSidebar } from "@/components/ui/sidebar";
import { useTranslations } from "@/i18n";
import { MenuTwoIcon, SearchIcon, XIcon } from "@/icons";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

/**
 * Header composition mirrors the Term-1 prototype: a sticky bar with a
 * bordered sidebar toggle, a wide rounded search field with a ⌘K hint,
 * and the theme / notification / user controls grouped at the end.
 * Behaviour is unchanged — search submits to /search, Ctrl+K focuses
 * the field, and the dropdowns are the existing components.
 */
export default function AppHeader() {
  const t = useTranslations("header");
  const tAuth = useTranslations("auth");
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [headerQuery, setHeaderQuery] = useState("");
  const { openMobile, toggleSidebar } = useSidebar();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 flex w-full shrink-0 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex grow flex-col items-center justify-between xl:flex-row xl:px-6">
        {/* Left side content */}
        <div className="flex w-full items-center justify-between gap-2 px-3 py-3 sm:gap-4 xl:justify-normal xl:px-0 xl:py-3.5">
          <Button
            variant="outline"
            size="icon"
            className="size-10 rounded-lg border-gray-200 text-gray-500 shadow-none lg:size-11 dark:border-gray-800 dark:bg-transparent dark:text-gray-400"
            onClick={toggleSidebar}
            aria-label={t("toggleSidebar")}
          >
            {openMobile ? (
              <XIcon className="size-6" />
            ) : (
              <MenuTwoIcon className="size-auto! rtl:-scale-x-100" />
            )}
          </Button>

          <Link to="/" className="flex items-center gap-2 xl:hidden">
            <span className="flex size-8 items-center justify-center overflow-hidden rounded-lg bg-brand-500">
              <img src="/images/logo/logo-icon.svg" alt="" className="size-8" />
            </span>
            <span className="text-sm font-bold text-gray-800 dark:text-white">
              {tAuth("appName")}
            </span>
          </Link>

          <div className="hidden xl:block">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = headerQuery.trim();
                if (q) {
                  void navigate(`/search?q=${encodeURIComponent(q)}`);
                }
              }}
            >
              <Field className="xl:w-[380px]">
                <InputGroup className="h-10 rounded-xl border-gray-200 bg-gray-50/50 shadow-none focus-within:border-brand-400 focus-within:bg-white dark:border-gray-800 dark:bg-gray-800/40">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon className="size-4 text-gray-400" />
                  </InputGroupAddon>
                  <InputGroupInput
                    ref={inputRef}
                    type="text"
                    value={headerQuery}
                    onChange={(e) => setHeaderQuery(e.target.value)}
                    placeholder={t("searchPlaceholder")}
                    className="text-sm text-gray-800 placeholder:text-gray-400 dark:text-white/90 dark:placeholder:text-gray-500"
                  />
                  <InputGroupAddon align="inline-end">
                    <button
                      type="button"
                      onClick={() => inputRef.current?.focus()}
                      className="inline-flex items-center gap-0.5 rounded-md border border-gray-200 bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                    >
                      <span>⌘</span>
                      <span>K</span>
                    </button>
                  </InputGroupAddon>
                </InputGroup>
              </Field>
            </form>
          </div>
        </div>

        {/* Right side content */}
        <div className="flex w-full items-center justify-between gap-3 px-3 pb-3 xl:w-auto xl:justify-end xl:px-0 xl:pb-0">
          <div className="flex items-center gap-3">
            <LanguageSwitcher />

            <ThemeToggleButton />

            <NotificationDropdown />
          </div>

          <UserDropdown />
        </div>
      </div>
    </header>
  );
}
