import styles from "@/components/landing/home-briefing.module.css";

export function BurningFlameIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={styles.flameIcon}
    >
      <circle cx="15.8" cy="2.6" r="1.15" fill="#fb923c" className={styles.flameEmberA} />
      <circle cx="8.2" cy="4.2" r="0.95" fill="#fbbf24" className={styles.flameEmberB} />
      <path
        className={styles.flameOuter}
        d="M12.1 1.4C11.5 5.4 7.8 7.5 5.6 10.8C3.5 14 3.8 18.2 6.5 20.8C8 22.2 10 22.9 12.2 22.9C17.2 22.9 20.4 19.2 20.2 14.2C20 10.2 16.9 8.1 15.7 5.4C15.1 3.9 15.2 2.7 15.6 1.8C14.2 1.5 13.1 1.4 12.1 1.4Z"
        fill="#ea580c"
      />
      <path
        className={styles.flameMid}
        d="M12.2 6.1C11.2 8.7 8.4 10.5 7.4 13.2C6.4 16.1 8.2 20.4 12 20.8C15.5 21.1 18.1 18.5 18 15.2C17.9 11.9 14.9 9.7 13.9 7.5C13.5 6.7 12.8 6.2 12.2 6.1Z"
        fill="#f97316"
      />
      <path
        className={styles.flameCore}
        d="M12.1 10.7C11 12.6 9.5 13.9 9.4 15.9C9.3 18.1 10.6 19.6 12.3 19.6C14 19.6 15.3 18.1 15.2 15.9C15.1 13.8 13.3 12.4 12.1 10.7Z"
        fill="#fde047"
      />
    </svg>
  );
}
