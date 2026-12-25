-- Lets the Admin give one manager (Editor) the finance and settings screens without making them an Admin.
ALTER TABLE "User" ADD COLUMN "fullAccess" BOOLEAN NOT NULL DEFAULT false;
