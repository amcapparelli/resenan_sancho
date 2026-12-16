import { UserLogged } from '../interfaces/user';
import REVIEW_CHANNELS from './constants/reviewChannels';
import isActiveChannel from './isActiveChannel';

/**
 * Whether the reviewer has at least one active review channel (non-blank URL,
 * see `isActiveChannel`), i.e. somewhere the author can read the review.
 * `reviewerInfo` is null/absent until the user saves "Mis reseñas literarias";
 * `/session` and `/login` return it straight from the DB, so channels there
 * carry no `selected` flag.
 */
const hasReviewChannel = (reviewerInfo: UserLogged['reviewerInfo']): boolean => {
  if (!reviewerInfo) return false;
  return REVIEW_CHANNELS.some(({ key }) => isActiveChannel(reviewerInfo[key]));
};

export default hasReviewChannel;
