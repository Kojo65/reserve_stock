import express, { Express } from "express";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import memorystore from "memorystore";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { sendVerificationEmail, generateVerificationToken } from "./emailService";
import type { User } from "@shared/schema";

const scryptAsync = promisify(scrypt);

// ✅ Hash password
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

// ✅ Compare passwords
async function comparePasswords(supplied: string, stored: string): Promise<boolean> {
  if (!stored.includes(".")) return false; // malformed hash
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

// ✅ Setup authentication
export function setupLocalAuth(app: Express) {
  // JSON body parser
  app.use(express.json());

  // Session store
  let sessionStore;
  if (process.env.USE_MOCK_DB === "true") {
    console.log("[Auth] Using in-memory session store for development.");
    const MemoryStore = memorystore(session);
    sessionStore = new MemoryStore({ checkPeriod: 86400000 });
  } else {
    console.log("[Auth] Using PostgreSQL session store.");
    const PostgresSessionStore = connectPgSimple(session);
    sessionStore = new PostgresSessionStore({
      conString: process.env.DATABASE_URL,
      createTableIfMissing: false,
    });
  }

  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET || "stocks-reserve-secret",
    resave: false,
    saveUninitialized: false,
    store: sessionStore,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
    },
  };

  app.set("trust proxy", 1);
  app.use(session(sessionSettings));
  app.use(passport.initialize());
  app.use(passport.session());

  // ✅ Passport local strategy (explicit fields)
  passport.use(
    new LocalStrategy(
      { usernameField: "username", passwordField: "password" },
      async (username, password, done) => {
        try {
          const user = await storage.getUserByUsername(username);
          if (!user) {
            return done(null, false, { message: "Invalid username or password" });
          }

          const match = await comparePasswords(password, user.password);
          if (!match) {
            return done(null, false, { message: "Invalid username or password" });
          }

          // Allow unverified emails in development mode
          if (process.env.NODE_ENV !== "development" && !user.isEmailVerified) {
            return done(null, false, { message: "Please verify your email before logging in." });
          }

          return done(null, user);
        } catch (error) {
          return done(error);
        }
      }
    )
  );

  passport.serializeUser((user: any, done) => done(null, user.id));
  passport.deserializeUser(async (id: string, done) => {
    try {
      const user = await storage.getUser(id);
      done(null, user || false);
    } catch (error) {
      done(error);
    }
  });

  // ✅ Register endpoint
  app.post("/api/register", async (req, res) => {
    try {
      const { username, email, password, firstName, lastName } = req.body;

      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }

      if (await storage.getUserByUsername(username)) {
        return res.status(400).json({ message: "Username already exists" });
      }

      if (email && (await storage.getUserByEmail(email))) {
        return res.status(400).json({ message: "Email already registered" });
      }

      const hashedPassword = await hashPassword(password);
      const verificationToken = email ? generateVerificationToken() : null;
      const isDev = process.env.NODE_ENV === "development";
      const tokenExpires = isDev || !email ? null : new Date(Date.now() + 86400000);

      const user = await storage.createUser({
        username,
        email,
        password: hashedPassword,
        firstName: firstName || null,
        lastName: lastName || null,
        profileImageUrl: null,
        role: "user",
        isEmailVerified: isDev,
        emailVerificationToken: isDev ? null : verificationToken,
        emailVerificationExpires: tokenExpires,
      });

      await storage.createWallet({
        userId: user.id,
        balance: "0",
        currency: "USD",
      });

      if (email && !user.isEmailVerified && verificationToken) {
        try {
          await sendVerificationEmail(email, username, verificationToken);
        } catch (err) {
          console.error("⚠️ Email sending error:", err);
        }
        return res.status(201).json({
          message: "Registration successful! Please check your email to verify your account.",
        });
      }

      res.status(201).json({
        message: user.isEmailVerified
          ? "Registration successful! Your account is active."
          : "Registration successful! Please contact support for account activation.",
      });
    } catch (error: any) {
      console.error("❌ Registration error:", error);
      res.status(500).json({ message: "Registration failed", error: error.message });
    }
  });

  // ✅ Login endpoint
  app.post("/api/login", (req, res, next) => {
    passport.authenticate("local", (err: any, user: User, info: any) => {
      if (err) return res.status(500).json({ message: "Login error" });
      if (!user) return res.status(401).json({ message: info?.message || "Invalid credentials" });

      req.login(user, (loginErr) => {
        if (loginErr) return res.status(500).json({ message: "Login failed" });
        res.json({
          id: user.id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isEmailVerified: user.isEmailVerified,
        });
      });
    })(req, res, next);
  });

  // ✅ Logout endpoint
  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      res.json({ message: "Logged out successfully" });
    });
  });

  // ✅ Current user endpoint
  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    const user = req.user as User;
    res.json({
      id: user.id,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
    });
  });
}

// ✅ Export requireAuth middleware
export function requireAuth(req: any, res: any, next: any) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json({ message: "Authentication required" });
  }
  next();
}
