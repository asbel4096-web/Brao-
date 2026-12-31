import { listingIdOfChatSuffix } from "./electronics/core";
import { listingPath } from "./electronics/text";
import { chatListingPath as carOrPropertyPath } from "./real-estate/core";

/** The page of what a chat is about: an electronics product, a property, or a car. */
export function chatListingPath(listingId: string): string {
  const id = listingIdOfChatSuffix(listingId);
  return id === null ? carOrPropertyPath(listingId) : listingPath(id);
}
