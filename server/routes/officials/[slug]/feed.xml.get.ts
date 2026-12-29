import { officialFeed } from '../../../../app/utils/feeds'

/** RSS feed of one official or candidate: votes, contributions from committees and outside spending. */
export default defineEventHandler(event => feedResponse(event, officialFeed, officialFeedItems))
