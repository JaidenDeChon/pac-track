import { donorFeed } from '../../../../app/utils/feeds'

/** RSS feed of one committee: contributions to candidates and outside spending. */
export default defineEventHandler(event => feedResponse(event, donorFeed, donorFeedItems))
