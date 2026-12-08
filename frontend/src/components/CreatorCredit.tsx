import { ArrowUpRight } from 'lucide-react';

export const CREATOR_PROFILE_URL = 'https://github.com/Alok-Yadav25';

export function CreatorCredit({ className = '' }: { className?: string }) {
  return (
    <a
      className={`creator-credit ${className}`}
      href={CREATOR_PROFILE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Made by Alok Yadav — GitHub profile (opens in a new tab)"
    >
      <img
        className="github-mark"
        src="/assets/icons/github-mark.svg"
        alt=""
        width={16}
        height={16}
      />
      <span>
        Made by <strong>Alok Yadav</strong>
      </span>
      <ArrowUpRight size={13} aria-hidden="true" />
    </a>
  );
}

export function GitHubProfileLink() {
  return (
    <a
      className="github-profile-link"
      href={CREATOR_PROFILE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Alok Yadav’s GitHub profile (opens in a new tab)"
      title="Alok Yadav on GitHub"
    >
      <img
        className="github-mark"
        src="/assets/icons/github-mark.svg"
        alt=""
        width={22}
        height={22}
      />
    </a>
  );
}
