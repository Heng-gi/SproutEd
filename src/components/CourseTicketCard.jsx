import React from "react";
import { ArrowRight, BookOpen, Ellipsis, FileText, MessageCircle } from "lucide-react";

const palettes = [
  { bg: "#334763", ink: "#e8f0fb", accent: "#93b4e8", soft: "rgba(255,255,255,0.12)" },
  { bg: "#e9dfef", ink: "#342843", accent: "#7b5ea7", soft: "rgba(52,40,67,0.08)" },
  { bg: "#b5d1c0", ink: "#1d3d2f", accent: "#3f7d5f", soft: "rgba(29,61,47,0.08)" },
  { bg: "#dce6f8", ink: "#223656", accent: "#4c6694", soft: "rgba(34,54,86,0.08)" },
  { bg: "#efe8db", ink: "#473a27", accent: "#9c7a42", soft: "rgba(71,58,39,0.08)" },
  { bg: "#f2e1e4", ink: "#4a2730", accent: "#a35568", soft: "rgba(74,39,48,0.08)" },
];

function hashSeed(text) {
  let hash = 0;
  const source = String(text || "course");
  for (let i = 0; i < source.length; i++) {
    hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function CourseIllustration({ seed, palette }) {
  const variant = seed % 4;
  if (variant === 0) {
    /* Relational tables & index tree */
    return (
      <svg className="course-ticket-art" viewBox="0 0 320 150" aria-hidden="true">
        <rect width="320" height="150" fill={palette.bg} />
        <g opacity="0.22" stroke={palette.ink} strokeWidth="1" strokeDasharray="3 4">
          <line x1="160" y1="42" x2="96" y2="86" />
          <line x1="160" y1="42" x2="224" y2="86" />
          <line x1="96" y1="86" x2="224" y2="86" />
        </g>
        <rect x="118" y="22" width="84" height="34" rx="8" fill={palette.soft} stroke={palette.ink} strokeWidth="1.4" />
        <line x1="118" y1="34" x2="202" y2="34" stroke={palette.ink} strokeOpacity="0.4" strokeWidth="1.1" />
        <circle cx="129" cy="28" r="2.2" fill={palette.accent} />
        <rect x="137" y="26.5" width="44" height="3" rx="1.5" fill={palette.ink} fillOpacity="0.7" />
        <rect x="128" y="42" width="58" height="3" rx="1.5" fill={palette.ink} fillOpacity="0.45" />

        <rect x="52" y="76" width="88" height="48" rx="9" fill={palette.soft} stroke={palette.ink} strokeWidth="1.4" />
        <line x1="52" y1="90" x2="140" y2="90" stroke={palette.ink} strokeOpacity="0.35" strokeWidth="1.1" />
        <rect x="64" y="81.5" width="40" height="3.2" rx="1.6" fill={palette.ink} fillOpacity="0.72" />
        <rect x="64" y="99" width="56" height="3" rx="1.5" fill={palette.ink} fillOpacity="0.45" />
        <rect x="64" y="109" width="42" height="3" rx="1.5" fill={palette.accent} fillOpacity="0.85" />

        <rect x="180" y="76" width="88" height="48" rx="9" fill={palette.soft} stroke={palette.ink} strokeWidth="1.4" />
        <line x1="180" y1="90" x2="268" y2="90" stroke={palette.ink} strokeOpacity="0.35" strokeWidth="1.1" />
        <rect x="192" y="81.5" width="46" height="3.2" rx="1.6" fill={palette.ink} fillOpacity="0.72" />
        <rect x="192" y="99" width="60" height="3" rx="1.5" fill={palette.ink} fillOpacity="0.45" />
        <rect x="192" y="109" width="38" height="3" rx="1.5" fill={palette.accent} fillOpacity="0.85" />
      </svg>
    );
  }
  if (variant === 1) {
    /* Algorithmic graph & knowledge nodes */
    return (
      <svg className="course-ticket-art" viewBox="0 0 320 150" aria-hidden="true">
        <rect width="320" height="150" fill={palette.bg} />
        <g stroke={palette.ink} strokeWidth="1.4" strokeOpacity="0.55" fill="none">
          <path d="M72 96 C102 42, 140 42, 162 74 S218 112, 248 54" />
          <line x1="114" y1="54" x2="162" y2="74" />
          <line x1="162" y1="74" x2="206" y2="42" />
          <line x1="162" y1="74" x2="196" y2="112" />
          <line x1="72" y1="96" x2="128" y2="112" />
        </g>
        {[
          [72, 96, 9, false],
          [114, 54, 7, false],
          [162, 74, 13, true],
          [206, 42, 8, false],
          [248, 54, 10, true],
          [128, 112, 6, false],
          [196, 112, 8, false],
        ].map(([cx, cy, r, solid], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill={solid ? palette.accent : palette.bg}
            stroke={palette.ink}
            strokeWidth="1.5"
          />
        ))}
      </svg>
    );
  }
  if (variant === 2) {
    /* Architectural study blocks & isometric pages */
    return (
      <svg className="course-ticket-art" viewBox="0 0 320 150" aria-hidden="true">
        <rect width="320" height="150" fill={palette.bg} />
        <g transform="translate(88 22)" stroke={palette.ink} strokeWidth="1.4" strokeLinejoin="round">
          <rect x="28" y="8" width="88" height="96" rx="10" fill={palette.soft} />
          <rect x="16" y="18" width="88" height="96" rx="10" fill={palette.bg} />
          <rect x="30" y="34" width="46" height="5" rx="2.5" fill={palette.accent} stroke="none" />
          <rect x="30" y="48" width="60" height="3.5" rx="1.75" fill={palette.ink} fillOpacity="0.45" stroke="none" />
          <rect x="30" y="59" width="52" height="3.5" rx="1.75" fill={palette.ink} fillOpacity="0.35" stroke="none" />
          <rect x="30" y="70" width="58" height="3.5" rx="1.75" fill={palette.ink} fillOpacity="0.35" stroke="none" />
          <rect x="30" y="84" width="32" height="14" rx="7" fill={palette.soft} strokeWidth="1.2" />
          <circle cx="116" cy="24" r="14" fill={palette.accent} stroke="none" opacity="0.88" />
          <path d="M111 24l3.5 3.5L122 20" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </svg>
    );
  }
  /* Coordinate vectors & smooth analytical curve */
  return (
    <svg className="course-ticket-art" viewBox="0 0 320 150" aria-hidden="true">
      <rect width="320" height="150" fill={palette.bg} />
      <g stroke={palette.ink} strokeOpacity="0.16" strokeWidth="1">
        <line x1="48" y1="30" x2="48" y2="122" />
        <line x1="48" y1="122" x2="274" y2="122" />
        <line x1="48" y1="76" x2="274" y2="76" strokeDasharray="4 4" />
        <line x1="160" y1="30" x2="160" y2="122" strokeDasharray="4 4" />
      </g>
      <path
        d="M54 114 C96 112, 114 44, 160 66 S228 106, 266 38"
        fill="none"
        stroke={palette.accent}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="160" cy="66" r="5" fill={palette.bg} stroke={palette.ink} strokeWidth="2" />
      <circle cx="266" cy="38" r="5" fill={palette.accent} stroke={palette.ink} strokeWidth="1.8" />
      <rect x="74" y="34" width="54" height="22" rx="6" fill={palette.soft} stroke={palette.ink} strokeWidth="1.2" />
      <rect x="84" y="43" width="34" height="3.5" rx="1.75" fill={palette.ink} fillOpacity="0.65" />
    </svg>
  );
}

export function CourseTicketCard({
  course,
  title,
  description,
  docCount,
  chatCount,
  onOpen,
  onOptions,
  t,
}) {
  const seed = hashSeed(course.id || title);
  const palette = palettes[seed % palettes.length];
  const statusLabel = course.updated ? t(course.updated) : course.demo ? t("Sample") : t("Active");

  return (
    <article className="course-ticket-wrap">
      <div className="course-ticket-card">
        <div className="course-ticket-banner" style={{ background: palette.bg }}>
          <CourseIllustration seed={seed} palette={palette} />
          <button
            type="button"
            className="icon-btn course-ticket-menu"
            aria-label={t("Course options")}
            title={t("Course options")}
            onClick={onOptions}
          >
            <Ellipsis size={17} aria-hidden="true" />
          </button>
        </div>

        <button type="button" className="course-ticket-body" onClick={onOpen}>
          <span className="course-ticket-eyebrow">
            <BookOpen size={13} aria-hidden="true" />
            <span>AILearner</span>
          </span>
          <h2>{title}</h2>
          <p className="course-ticket-desc">
            {description || t("Add a short description for this course.")}
          </p>
          <div className="course-ticket-chips">
            <span className="course-ticket-chip">
              <FileText size={12} aria-hidden="true" />
              {t("{count} documents", { count: docCount })}
            </span>
            <span className="course-ticket-chip">
              <MessageCircle size={12} aria-hidden="true" />
              {t("{count} conversations", { count: chatCount })}
            </span>
          </div>
        </button>

        <div className="course-ticket-seam" aria-hidden="true" />

        <div className="course-ticket-stub">
          <div className="course-ticket-stub-meta">
            <span className="course-ticket-stub-label">{t("Workspace")}</span>
            <span className="course-ticket-stub-pill">{statusLabel}</span>
          </div>
          <button
            type="button"
            className="course-ticket-go"
            aria-label={t("Open {name}", { name: title })}
            onClick={onOpen}
          >
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
