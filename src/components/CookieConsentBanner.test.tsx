import React from 'react';
import {
  act, fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/router';
import { ThemeProvider } from 'styled-components';
import { StyledTheme } from '../store/context/StylesContext/Theme';
import * as consent from '../utils/analytics/consent';
import CookieConsentBanner from './CookieConsentBanner';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key.split('.').pop() ?? key }),
}));

jest.mock('react-ga4', () => ({
  __esModule: true,
  default: { gtag: jest.fn() },
}));

jest.mock('next/router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('../utils/analytics/consent', () => ({
  ...jest.requireActual('../utils/analytics/consent'),
  getStoredConsent: jest.fn(),
  storeConsent: jest.fn(),
  updateConsent: jest.fn(),
}));

const mockedConsent = consent as jest.Mocked<typeof consent>;
const useRouterMock = useRouter as jest.Mock;

const renderBanner = (pathname = '/') => {
  useRouterMock.mockReturnValue({ pathname });
  return render(
    <ThemeProvider theme={StyledTheme}>
      <CookieConsentBanner />
    </ThemeProvider>,
  );
};

describe('CookieConsentBanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('blocking modal (any route but /legal)', () => {
    it('renders a labelled, described modal dialog when there is no stored consent', () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);

      renderBanner();

      const dialog = screen.getByRole('dialog', { name: 'title' });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(dialog).toHaveAccessibleDescription('body');
      expect(screen.getByRole('heading', { name: 'title' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'moreInfo' })).toHaveAttribute('href', '/legal');
    });

    it('moves focus to the dialog itself, not to the accept button', () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);

      renderBanner();

      const dialog = screen.getByRole('dialog', { name: 'title' });
      expect(dialog).toHaveFocus();
      expect(screen.getByRole('button', { name: 'accept' })).not.toHaveFocus();
    });

    it('is not rendered when consent was already stored', () => {
      mockedConsent.getStoredConsent.mockReturnValue('granted');

      renderBanner();

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('accepting updates and stores consent, then closes the dialog', async () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);
      const user = userEvent.setup();

      renderBanner();
      await user.click(screen.getByRole('button', { name: 'accept' }));

      expect(mockedConsent.updateConsent).toHaveBeenCalledWith('granted');
      expect(mockedConsent.storeConsent).toHaveBeenCalledWith('granted');
      // MUI keeps the dialog mounted during its fade-out transition.
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('declining updates and stores consent, then closes the dialog', async () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);
      const user = userEvent.setup();

      renderBanner();
      await user.click(screen.getByRole('button', { name: 'decline' }));

      expect(mockedConsent.updateConsent).toHaveBeenCalledWith('denied');
      expect(mockedConsent.storeConsent).toHaveBeenCalledWith('denied');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    describe('dismissal attempts', () => {
      // A dismissed MUI dialog stays mounted while it fades out, so asserting
      // right after the event would pass even if it were closing. Fake timers
      // let each test run past the exit transition before checking.
      const MUI_EXIT_TRANSITION_MS = 500;

      beforeEach(() => {
        jest.useFakeTimers();
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      const expectDialogStillOpen = () => {
        act(() => {
          jest.advanceTimersByTime(MUI_EXIT_TRANSITION_MS);
        });
        expect(screen.getByRole('dialog', { name: 'title' })).toBeInTheDocument();
        expect(mockedConsent.storeConsent).not.toHaveBeenCalled();
      };

      it('does not close on Escape', () => {
        mockedConsent.getStoredConsent.mockReturnValue(null);

        renderBanner();
        fireEvent.keyDown(screen.getByRole('dialog', { name: 'title' }), { key: 'Escape' });

        expectDialogStillOpen();
      });

      it('does not close on backdrop click', () => {
        mockedConsent.getStoredConsent.mockReturnValue(null);

        renderBanner();
        // MUI treats a click as a backdrop click only when both mousedown and
        // click land on the dialog container (the area around the paper).
        const container = document.querySelector('.MuiDialog-container') as HTMLElement;
        fireEvent.mouseDown(container);
        fireEvent.click(container);

        expectDialogStillOpen();
      });
    });
  });

  describe('route transitions', () => {
    const renderAt = (pathname: string) => {
      useRouterMock.mockReturnValue({ pathname });
      return (
        <ThemeProvider theme={StyledTheme}>
          <CookieConsentBanner />
        </ThemeProvider>
      );
    };

    const expectNoAncestorAriaHidden = (element: HTMLElement) => {
      let node: HTMLElement | null = element;
      while (node) {
        expect(node).not.toHaveAttribute('aria-hidden');
        node = node.parentElement;
      }
    };

    it('switching from / to /legal swaps the modal for the non-blocking card', () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);

      const { container, rerender } = render(renderAt('/'));
      expect(screen.getByRole('dialog', { name: 'title' })).toBeInTheDocument();
      // Preconditions: the modal locks scroll and hides the page from AT.
      expect(document.body.style.overflow).toBe('hidden');
      expect(container).toHaveAttribute('aria-hidden', 'true');

      rerender(renderAt('/legal'));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'title' })).toBeInTheDocument();
      // The policy must be scrollable and reachable by assistive tech again.
      expect(document.body.style.overflow).not.toBe('hidden');
      expectNoAncestorAriaHidden(container);
    });

    it('switching from /legal to / shows the blocking modal', () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);

      const { rerender } = render(renderAt('/legal'));
      expect(screen.getByRole('region', { name: 'title' })).toBeInTheDocument();

      rerender(renderAt('/'));

      expect(screen.queryByRole('region', { name: 'title' })).not.toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'title' })).toHaveAttribute('aria-modal', 'true');
    });
  });

  describe('non-blocking card on /legal', () => {
    it('renders the consent card without a modal or backdrop', () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);

      renderBanner('/legal');

      expect(screen.getByRole('region', { name: 'title' })).toHaveAccessibleDescription('body');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.querySelector('.MuiBackdrop-root')).toBeNull();
      expect(screen.getByRole('button', { name: 'accept' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'decline' })).toBeInTheDocument();
    });

    it('still records the choice and hides the card', async () => {
      mockedConsent.getStoredConsent.mockReturnValue(null);
      const user = userEvent.setup();

      renderBanner('/legal');
      await user.click(screen.getByRole('button', { name: 'decline' }));

      expect(mockedConsent.updateConsent).toHaveBeenCalledWith('denied');
      expect(mockedConsent.storeConsent).toHaveBeenCalledWith('denied');
      expect(screen.queryByRole('region', { name: 'title' })).not.toBeInTheDocument();
    });

    it('is not rendered when consent was already stored', () => {
      mockedConsent.getStoredConsent.mockReturnValue('denied');

      renderBanner('/legal');

      expect(screen.queryByRole('region', { name: 'title' })).not.toBeInTheDocument();
    });
  });
});
