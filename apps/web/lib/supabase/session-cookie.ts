/**
 * Cookie options that end the staff sign-in when the browser closes. The library keeps
 * its cookie for 400 days whatever age it is given; removals (age 0) keep theirs.
 */
export const endWithBrowser = <T extends { maxAge?: number }>({ maxAge, ...options }: T) => (maxAge ? options : { ...options, maxAge });
