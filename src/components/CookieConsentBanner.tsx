import React, {
  useCallback, useEffect, useId, useState,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import styledComponents, { css } from 'styled-components';
import { useTranslation } from 'react-i18next';
import { Button } from '@mui/material';
import Dialog from '@mui/material/Dialog';
import { getStoredConsent, storeConsent, updateConsent } from '../utils/analytics/consent';

type ConsentChoice = 'granted' | 'denied';

// The "more information" link points here. On this route the consent UI must
// not block the page, otherwise the visitor couldn't read the very policy
// they opened to make an informed choice.
const LEGAL_PATHNAME = '/legal';

// Mirrors MUI's default `theme.zIndex.modal` (the Dialog's own layer), so the
// pinned /legal card sits above the header/app bar just like the modal does.
// The app's MUI theme doesn't override zIndex.
const MUI_MODAL_Z_INDEX = 1300;

interface ConsentContentProps {
  titleId: string;
  bodyId: string;
  onChoice: (choice: ConsentChoice) => void;
}

// Shared by the blocking modal and the non-blocking /legal card so both
// variants always show the same text, link and equally weighted buttons.
const ConsentContent = ({ titleId, bodyId, onChoice }: ConsentContentProps): JSX.Element => {
  const { t } = useTranslation('common');

  return (
    <>
      <Title id={titleId}>{t('cookieConsent.title')}</Title>
      <Text id={bodyId}>{t('cookieConsent.body')}</Text>
      <Footer>
        <MoreInfoLink href={LEGAL_PATHNAME}>{t('cookieConsent.moreInfo')}</MoreInfoLink>
        <Choices>
          <DeclineButton variant="outlined" size="medium" onClick={() => onChoice('denied')}>
            {t('cookieConsent.decline')}
          </DeclineButton>
          <AcceptButton variant="contained" size="medium" onClick={() => onChoice('granted')}>
            {t('cookieConsent.accept')}
          </AcceptButton>
        </Choices>
      </Footer>
    </>
  );
};

const CookieConsentBanner = (): JSX.Element | null => {
  const { pathname } = useRouter();
  const titleId = useId();
  const bodyId = useId();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Runs client-only, after the first paint: `getStoredConsent` reads
    // `localStorage`, which isn't available during SSR and would otherwise
    // cause a hydration mismatch if checked on the initial render.
    if (getStoredConsent() === null) {
      setIsVisible(true);
    }
  }, []);

  const handleChoice = (choice: ConsentChoice) => {
    updateConsent(choice);
    storeConsent(choice);
    setIsVisible(false);
  };

  // MUI's focus trap focuses its role="presentation" container on open,
  // which screen readers announce as nothing. Focusing the dialog paper
  // instead announces its name and description, and still avoids autofocusing
  // a button. This ref runs in the commit phase, before the trap's effect, so
  // the trap sees focus already inside and leaves it there. Must be stable:
  // a new callback each render would re-run it and steal focus from buttons.
  const focusDialogPaper = useCallback((paper: HTMLDivElement | null) => {
    paper?.focus();
  }, []);

  const isLegalPage = pathname === LEGAL_PATHNAME;

  if (isLegalPage) {
    if (!isVisible) return null;

    // Non-blocking variant: no backdrop, scroll lock or focus trap, so the
    // policy stays readable while the choice is still one click away.
    return (
      <PinnedCard role="region" aria-labelledby={titleId} aria-describedby={bodyId}>
        <ConsentContent titleId={titleId} bodyId={bodyId} onChoice={handleChoice} />
      </PinnedCard>
    );
  }

  return (
    <StyledDialog
      open={isVisible}
      // No `onClose` on purpose: backdrop clicks and Escape must not dismiss
      // the dialog, the visitor has to accept or decline explicitly. MUI
      // still receives the Escape key; `disableEscapeKeyDown` keeps that intent
      // explicit and guarantees `onClose` won't fire for it if one is added.
      disableEscapeKeyDown
      maxWidth={false}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      // MUI puts role="dialog" on the paper but never emits aria-modal (same
      // workaround as ContactModal).
      PaperProps={{ 'aria-modal': true, tabIndex: -1, ref: focusDialogPaper }}
    >
      <ConsentContent titleId={titleId} bodyId={bodyId} onChoice={handleChoice} />
    </StyledDialog>
  );
};

// Shared card look for both variants. Kept small (short text, no images) so
// it doesn't become the page's LCP element.
const cardStyles = css`
  box-sizing: border-box;
  width: calc(100% - 32px);
  max-width: 480px;
  padding: 24px;
  border: 1px solid ${({ theme }) => theme.lightBorder};
  border-radius: 14px;
  background: ${({ theme }) => theme.appBackground};
  box-shadow: 0 24px 60px rgba(61, 58, 53, 0.28);

  @media (max-width: 480px) {
    padding: 20px 16px;
  }
`;

// MUI's default modal z-index (theme.zIndex.modal) already sits above the
// app bar/drawer, so the Dialog needs no z-index override.
const StyledDialog = styledComponents(Dialog)`
  & .MuiBackdrop-root {
    background: rgba(61, 58, 53, 0.55);
  }

  & .MuiDialog-paper {
    ${cardStyles}
    margin: 16px;

    /* Focused programmatically on open only to move the screen reader into
       the dialog; it isn't an interactive control, so no focus ring. */
    &:focus {
      outline: none;
    }
  }
`;

// Sticky rather than fixed: the banner is mounted after the page layout in
// _app.tsx, so in normal flow it sits after the footer. Sticky keeps it pinned
// to the viewport bottom while reading, yet it still occupies its own space at
// the end of the document, so the last policy section and the footer can
// always be scrolled into view above it. No spacer to keep in sync with the
// card's height (which varies with viewport and language).
const PinnedCard = styledComponents.div`
  ${cardStyles}
  position: sticky;
  bottom: 16px;
  margin: 0 auto 16px;
  z-index: ${MUI_MODAL_Z_INDEX};
`;

const Title = styledComponents.h2`
  margin: 0 0 8px;
  font-family: ${({ theme }) => theme.fontFamily};
  font-size: 1.25rem;
  font-weight: 700;
  color: ${({ theme }) => theme.ink};
`;

const Text = styledComponents.p`
  margin: 0;
  font-family: ${({ theme }) => theme.fontFamily};
  font-size: 0.95rem;
  line-height: 1.5;
  color: ${({ theme }) => theme.ink};
`;

const Footer = styledComponents.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 20px;

  @media (max-width: 480px) {
    flex-direction: column;
    align-items: stretch;
    text-align: center;
  }
`;

// Two equal grid columns rather than intrinsic widths: decline and accept stay
// exactly the same size whatever the translation length (legal requirement:
// rejecting must be as easy and as visible as accepting).
//
// It grows to fill the row (flex-basis 260px): next to the link it takes the
// remaining width, and once it wraps onto its own line it spans the full card
// instead of hugging one side.
const Choices = styledComponents.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  flex: 1 1 260px;

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
    /* The footer becomes a column here, so the 260px flex-basis would turn
       into a height and stretch the buttons vertically. */
    flex: none;
  }
`;

// Same terracotta/white fill used by the other primary CTAs already
// redesigned on the site (e.g. FilterButton): MUI's `color="primary"` maps to
// the old palette (theme.main / theme.contrastText), so both colors are set
// explicitly here instead. Hover reuses FilterButton's darker terracotta.
const AcceptButton = styledComponents(Button)`
  && {
    background-color: ${({ theme }) => theme.terracotta};
    color: ${({ theme }) => theme.white};

    &:hover {
      background-color: #a84a1b;
    }
  }
`;

// Same size as the accept button on purpose: both choices carry equal visual
// weight. They're told apart by fill vs. outline rather than by color, so
// accepting isn't nudged as the "default" path and no new color is added
// outside the theme. `color="primary"` (theme.main / theme.contrastText) is
// too light for outlined text on this card's cream background, so text and
// border use `theme.ink`. The border is ink rather than `theme.lightBorder`
// because a pale outline reads as disabled on cream, which would undercut the
// equal-weight requirement; hover darkens to brown and never goes fainter.
const DeclineButton = styledComponents(Button)`
  && {
    color: ${({ theme }) => theme.ink};
    border-color: ${({ theme }) => theme.ink};

    &:hover {
      border-color: ${({ theme }) => theme.brown};
      background-color: transparent;
    }
  }
`;

// Local replacement for the shared `StyledLink`, which still carries the old
// yellow/orange palette used by legacy auth pages. `styled(Link)` renders a
// single <a> (see BlockLink for the same pattern) instead of nesting a Link
// inside another element. Brown at rest for contrast on the cream card
// background, terracotta on hover/focus — same reasoning as BlockLink.
const MoreInfoLink = styledComponents(Link)`
  font-family: ${({ theme }) => theme.fontFamily};
  font-size: 0.95rem;
  font-weight: 600;
  color: ${({ theme }) => theme.brown};
  text-decoration: none;

  &:hover {
    color: ${({ theme }) => theme.terracotta};
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.terracotta};
    outline-offset: 3px;
  }
`;

export default CookieConsentBanner;
