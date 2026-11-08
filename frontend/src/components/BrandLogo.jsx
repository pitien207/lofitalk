import { CrownIcon, ShieldCheckIcon } from "lucide-react";
import logo from "../pictures/others/LofiTalk_logo.png";

const BADGES = {
  admin: { Icon: ShieldCheckIcon, label: "Admin", className: "bg-primary text-primary-content" },
  plus: { Icon: CrownIcon, label: "Plus", className: "bg-secondary text-secondary-content" },
};

/**
 * The round LofiTalk logo. Admin and Plus accounts get a small badge on its
 * bottom-right edge (instead of an icon next to the "LofiTalk" wordmark).
 */
const BrandLogo = ({ accountType, alt = "LofiTalk", small = false }) => {
  const badge = BADGES[accountType];
  const BadgeIcon = badge?.Icon;

  return (
    <span className="relative inline-block shrink-0">
      <img
        src={logo}
        alt={alt}
        className={`${small ? "size-8" : "size-10"} rounded-full object-cover`}
      />
      {badge && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full ring-2 ring-base-200 ${
            small ? "size-3.5" : "size-4"
          } ${badge.className}`}
          title={badge.label}
        >
          <BadgeIcon className={small ? "size-2" : "size-2.5"} strokeWidth={3} aria-hidden="true" />
          <span className="sr-only">{badge.label}</span>
        </span>
      )}
    </span>
  );
};

export default BrandLogo;
