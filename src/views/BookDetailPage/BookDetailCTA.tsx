import React from 'react';
import Link from 'next/link';
import styled, { css } from 'styled-components';
import { useRouter } from 'next/router';
import formatAvailableCopies from '../../utils/formatAvailableCopies';

// ─── Types ───────────────────────────────────────────────────────────────────

interface BookDetailCTAProps {
  isLoggedIn: boolean;
  // Only read when logged in: requesting a copy requires at least one review
  // channel so the author knows where the review will be published.
  canRequestCopy: boolean;
  copies: number;
  onRequest: () => void;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const NO_CHANNEL_NOTICE = 'Para pedir un ejemplar, añade dónde publicas tus reseñas y así quien escribió el libro sabrá dónde leerte. No necesitas un blog: basta con tu perfil de Amazon o Goodreads.';

const ADD_CHANNEL_HREF = '/account?section=spaces';

// ─── Shared reduced-motion guard ─────────────────────────────────────────────

const reducedMotion = css`
  @media (prefers-reduced-motion: reduce) {
    transform: none;
    transition: none;
  }
`;

// ─── Styled ──────────────────────────────────────────────────────────────────

const Section = styled.section`
  padding: 16px 18px;
  background: ${({ theme }) => theme.white};
  border: 1px solid ${({ theme }) => theme.lightBorder};
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const NoticeText = styled.p`
  font-family: 'Source Sans 3', sans-serif;
  font-size: 14px;
  color: ${({ theme }) => theme.ink};
  line-height: 1.5;
  margin: 0;
`;

const NoticeRow = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
`;

// styled(Link) renders a single semantic <a> with these styles, avoiding the
// legacy <Link><a/></Link> nesting that produced invalid HTML in Next 13+.
const PrimaryButtonAnchor = styled(Link)`
  background: ${({ theme }) => theme.terracotta};
  color: ${({ theme }) => theme.white};
  font-family: 'Source Sans 3', sans-serif;
  font-size: 14px;
  font-weight: 600;
  border-radius: 8px;
  padding: 12px 22px;
  border: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  min-height: 44px;
  text-decoration: none;
  transition: background 0.15s ease;

  &:hover {
    background: #a84a1b;
  }
`;

const LoginLink = styled(Link)`
  font-family: 'Source Sans 3', sans-serif;
  font-size: 13px;
  color: ${({ theme }) => theme.terracotta};
  text-decoration: underline;
  cursor: pointer;
`;

const AvailabilityRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

// Dot color reflects availability: success (green) when in stock, muted (grey)
// when unavailable. We avoid the previous always-green "GreenDot" so the empty
// state isn't visually misleading.
const AvailabilityDot = styled.span<{ $available: boolean }>`
  font-size: 10px;
  color: ${({ theme, $available }) => ($available ? theme.success : theme.muted)};
  line-height: 1;
`;

const AvailabilityText = styled.span`
  font-family: 'Source Sans 3', sans-serif;
  font-size: 13px;
  color: ${({ theme }) => theme.brown};
`;

const RequestButton = styled.button`
  background: ${({ theme }) => theme.amber};
  color: ${({ theme }) => theme.ink};
  font-family: 'Source Sans 3', sans-serif;
  font-size: 14px;
  font-weight: 600;
  border-radius: 8px;
  padding: 13px 22px;
  border: none;
  width: 100%;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.1s ease;

  &:hover {
    background: #d9a304;
  }

  &:active {
    transform: scale(0.98);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
    background: ${({ theme }) => theme.amber};
  }

  /* No hover/active feedback while disabled */
  &:disabled:hover {
    background: ${({ theme }) => theme.amber};
  }

  &:disabled:active {
    transform: none;
  }

  ${reducedMotion}
`;

// ─── Component ───────────────────────────────────────────────────────────────

const BookDetailCTA: React.FC<BookDetailCTAProps> = ({
  isLoggedIn,
  canRequestCopy,
  copies,
  onRequest,
}) => {
  const router = useRouter();
  const isAvailable = copies > 0;
  return (
    <Section aria-label="Pedir ejemplar">
      {isLoggedIn ? (
        <>
          <AvailabilityRow>
            <AvailabilityDot $available={isAvailable} aria-hidden="true">
              ●
            </AvailabilityDot>
            <AvailabilityText>
              {isAvailable
                ? formatAvailableCopies(copies)
                : 'No disponible por ahora'}
            </AvailabilityText>
          </AvailabilityRow>

          {canRequestCopy ? (
            <RequestButton
              onClick={onRequest}
              disabled={!isAvailable}
              aria-label={isAvailable ? undefined : 'No disponible por ahora'}
            >
              Pedir un ejemplar →
            </RequestButton>
          ) : (
            // Shown regardless of stock: the missing channel is the blocker the
            // user can act on, even if copies come back later.
            <>
              <NoticeText>
                {NO_CHANNEL_NOTICE}
              </NoticeText>
              <NoticeRow>
                <PrimaryButtonAnchor
                  href={ADD_CHANNEL_HREF}
                  aria-label="Añadir dónde reseño en Mis reseñas literarias, en tu cuenta"
                >
                  Añadir dónde reseño →
                </PrimaryButtonAnchor>
              </NoticeRow>
            </>
          )}
        </>
      ) : (
        <>
          <NoticeText>
            Para pedir un ejemplar necesitas una cuenta gratuita.
          </NoticeText>

          <NoticeRow>
            <PrimaryButtonAnchor href="/register">
              Crear cuenta gratis →
            </PrimaryButtonAnchor>

            <LoginLink href={{ pathname: '/login', query: { previous: router.asPath } }}>
              Inicia sesión
            </LoginLink>
          </NoticeRow>
        </>
      )}
    </Section>
  )
};

export default BookDetailCTA;
