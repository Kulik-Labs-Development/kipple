-- better-auth >=1.7.3 no longer writes account.issuer (a 1.7.0-1.7.2 column);
-- its drizzle adapter rejects a required column it never writes. Kept nullable
-- (credential accounts still carry the value), not dropped.
ALTER TABLE "account" ALTER COLUMN "issuer" DROP NOT NULL;
