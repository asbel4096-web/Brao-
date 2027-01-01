import { listingIdOfChatSuffix } from "./electronics/core";
import { listingPath } from "./electronics/text";
import { itemOfChatSuffix, itemPath } from "./parts-stores/core";
import { chatListingPath as carOrPropertyPath } from "./real-estate/core";

/** The page of what a chat is about: an electronics product, a part of a shop, a property, or a car. */
export function chatListingPath(listingId: string): string {
  const id = listingIdOfChatSuffix(listingId);
  const part = itemOfChatSuffix(listingId);
  if (part !== null) return itemPath(part);
  return id === null ? carOrPropertyPath(listingId) : listingPath(id);
}
