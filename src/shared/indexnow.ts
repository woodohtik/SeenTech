/**
 * IndexNow (seen-indexnow-task.md): Bing, Yandex, Naver and Seznam are told of a new or changed
 * page of www.seentech.io as soon as it is live. Google does not use it.
 *
 * The key is public by nature: IndexNow reads it from the file at INDEXNOW_KEY_LOCATION
 * (public/<key>.txt, the key and nothing else) to see the site is ours.
 */
export const INDEXNOW_KEY = '1dc4b92a2cbbd25b78136cce75ffdbaa';
export const INDEXNOW_HOST = 'www.seentech.io';
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;
