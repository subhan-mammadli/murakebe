import { BookOpen, Cpu, ExternalLink, Info, Scale } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Chamfer } from '@/components/nisbet';
import { DISPLAY_FONT, PageShell, Panel, SectionTitle } from '@/components/PageShell';
import { SearchBar } from '@/components/SearchBar';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { searchTarget } from '@/lib/links';

const SOURCES = [
  { key: 'sourceTerms', href: 'https://www.youtube.com/t/terms' },
  { key: 'sourceCreators', href: 'https://www.youtube.com/creators/' },
  { key: 'sourceHow', href: 'https://www.youtube.com/howyoutubeworks/' },
] as const;

export function WhyCleanPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  useDocumentTitle(`${t('whyClean.title')} — murakebe`);

  const runSearch = (query: string) => {
    navigate(searchTarget(query));
  };

  const sections = [
    { icon: Cpu, title: t('whyClean.technicalTitle'), body: t('whyClean.technicalBody') },
    { icon: Scale, title: t('whyClean.legalTitle'), body: t('whyClean.legalBody') },
    { icon: BookOpen, title: t('whyClean.religiousTitle'), body: t('whyClean.religiousBody') },
  ];

  return (
    <PageShell
      eyebrow={t('whyClean.eyebrow')}
      title={t('whyClean.title')}
      intro={t('whyClean.intro')}
      width={820}
      search={
        <SearchBar
          onSubmit={runSearch}
          compact
          className="max-w-[520px]"
          placeholder={t('common.search')}
        />
      }
    >
      <Panel innerClassName="p-5 sm:p-7">
        {sections.map((section, index) => {
          const Icon = section.icon;
          return (
            <div key={section.title}>
              {index > 0 ? <div className="why-rule" aria-hidden="true" /> : null}
              <section className="why-section">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  <span
                    className="gold-text"
                    style={{ display: 'inline-flex', flexShrink: 0, paddingTop: 2 }}
                    aria-hidden="true"
                  >
                    <Icon size={18} strokeWidth={1.6} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <h2
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        flexWrap: 'wrap',
                        gap: 8,
                        margin: 0,
                        fontFamily: DISPLAY_FONT,
                        fontSize: 16,
                        fontWeight: 600,
                        letterSpacing: '-0.01em',
                        lineHeight: 1.35,
                        color: 'var(--nb-text-primary)',
                      }}
                    >
                      <span
                        className="nisbet-mono nisbet-nums gold-text"
                        style={{ fontSize: 11, letterSpacing: '0.08em' }}
                        aria-hidden="true"
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {section.title}
                    </h2>
                    <p className="why-body">{section.body}</p>
                  </div>
                </div>
              </section>
            </div>
          );
        })}
      </Panel>

      <Chamfer
        c={10}
        line="var(--nb-hairline)"
        surface="var(--nb-bg-recessed)"
        innerClassName="p-4 sm:p-5"
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <span
            className="gold-text"
            style={{ display: 'inline-flex', flexShrink: 0, paddingTop: 2 }}
            aria-hidden="true"
          >
            <Info size={16} strokeWidth={1.7} />
          </span>
          <p
            style={{
              margin: 0,
              fontSize: 12.5,
              lineHeight: 1.7,
              color: 'var(--nb-text-secondary)',
            }}
          >
            {t('whyClean.scholarNote')}
          </p>
        </div>
      </Chamfer>

      <Panel innerClassName="p-5 sm:p-6">
        <SectionTitle id="why-clean-sources" icon={<BookOpen size={16} strokeWidth={1.7} />}>
          {t('whyClean.sourcesTitle')}
        </SectionTitle>
        <ul className="page-list" aria-labelledby="why-clean-sources" style={{ marginTop: 8 }}>
          {SOURCES.map((source) => (
            <li key={source.key} style={{ padding: 0 }}>
              <a
                href={source.href}
                target="_blank"
                rel="noreferrer noopener"
                className="why-source-link"
              >
                <span>{t(`whyClean.${source.key}`)}</span>
                <ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </Panel>

      <div style={{ display: 'grid', gap: 18, marginTop: 4 }}>
        <p
          style={{
            margin: 0,
            fontSize: 11.5,
            lineHeight: 1.65,
            color: 'var(--nb-text-secondary)',
          }}
        >
          {t('whyClean.footer')}
        </p>
        <div>
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            className="nisbet-btn nisbet-btn--secondary"
          >
            <span>{t('whyClean.back')}</span>
          </button>
        </div>
      </div>
    </PageShell>
  );
}
