import {
  type User,
  type UpsertUser,
  type Wallet,
  type InsertWallet,
  type Investment,
  type Transaction,
  type InsertTransaction,
} from "@shared/schema";
import type { IStorage } from "./storage";
import { randomUUID } from "crypto";

export class MockStorage implements IStorage {
  private users: User[] = [];
  private wallets: Wallet[] = [];
  private investments: Investment[] = [];
  private transactions: Transaction[] = [];

  constructor() {
    console.log('[MockDB] MockStorage initialized. Using in-memory data store.');
  }

  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const user = this.users.find((u) => u.id === id);
    console.log(`[MockDB] getUser(${id}):`, user ? user.username : 'not found');
    return user ? { ...user } : undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const user = this.users.find((u) => u.username === username);
    console.log(`[MockDB] getUserByUsername(${username}):`, user ? user.username : 'not found');
    return user ? { ...user } : undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const user = this.users.find((u) => u.email === email);
    console.log(`[MockDB] getUserByEmail(${email}):`, user ? user.username : 'not found');
    return user ? { ...user } : undefined;
  }

  async createUser(userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
    console.log(`[MockDB] createUser: ${userData.username}`);
    const newUser: User = {
      id: randomUUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...userData,
    };
    this.users.push(newUser);
    console.log('[MockDB] Current users:', this.users.map(u => u.username));
    return { ...newUser };
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const existingUser = this.users.find((u) => u.id === userData.id);
    if (existingUser) {
      Object.assign(existingUser, userData, { updatedAt: new Date() });
      return { ...existingUser };
    }
    const newUser: User = {
      id: userData.id || randomUUID(),
      username: userData.username || (userData.email ? userData.email.split('@')[0] : `user_${randomUUID()}`),
      email: userData.email || '',
      password: userData.password || '',
      firstName: userData.firstName || null,
      lastName: userData.lastName || null,
      profileImageUrl: userData.profileImageUrl || null,
      role: userData.role || 'user',
      isEmailVerified: userData.isEmailVerified || false,
      emailVerificationToken: userData.emailVerificationToken || null,
      emailVerificationExpires: userData.emailVerificationExpires || null,
      passwordResetToken: userData.passwordResetToken || null,
      passwordResetExpires: userData.passwordResetExpires || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.push(newUser);
    return { ...newUser };
  }

  // Wallet operations
  async getUserWallet(userId: string): Promise<Wallet | undefined> {
    const wallet = this.wallets.find((w) => w.userId === userId);
    return wallet ? { ...wallet } : undefined;
  }

  async createWallet(walletData: InsertWallet): Promise<Wallet> {
    const newWallet: Wallet = {
      id: randomUUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...walletData,
    };
    this.wallets.push(newWallet);
    return { ...newWallet };
  }

  async updateWalletBalance(walletId: string, balance: string): Promise<Wallet> {
    const wallet = this.wallets.find((w) => w.id === walletId);
    if (!wallet) throw new Error("Wallet not found");
    wallet.balance = balance;
    wallet.updatedAt = new Date();
    return { ...wallet };
  }

  // Investment operations
  async getUserInvestments(userId: string): Promise<Investment[]> {
    return this.investments.filter((i) => i.userId === userId && i.isActive);
  }

  async createInvestment(investmentData: Omit<Investment, 'id' | 'createdAt' | 'updatedAt'>): Promise<Investment> {
    const newInvestment: Investment = {
      id: randomUUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...investmentData,
    };
    this.investments.push(newInvestment);
    return { ...newInvestment };
  }

  async updateInvestment(id: string, updates: Partial<Investment>): Promise<Investment> {
    const investment = this.investments.find((i) => i.id === id);
    if (!investment) throw new Error("Investment not found");
    Object.assign(investment, { ...updates, updatedAt: new Date() });
    return { ...investment };
  }

  // Transaction operations
  async getUserTransactions(userId: string, limit: number = 50): Promise<Transaction[]> {
    return this.transactions.filter((t) => t.userId === userId).slice(0, limit);
  }

  async createTransaction(transactionData: InsertTransaction): Promise<Transaction> {
    const newTransaction: Transaction = {
      id: randomUUID(),
      createdAt: new Date(),
      ...transactionData,
    };
    this.transactions.push(newTransaction);
    return newTransaction;
  }

  // Email verification
  async updateUserVerificationToken(userId: string, token: string, expires: Date): Promise<User> {
    const user = this.users.find(u => u.id === userId);
    if (!user) throw new Error("User not found");
    user.emailVerificationToken = token;
    user.emailVerificationExpires = expires;
    user.updatedAt = new Date();
    return { ...user };
  }

  async verifyUserEmail(token: string): Promise<User | null> {
    const user = this.users.find((u) => u.emailVerificationToken === token);
    if (!user || !user.emailVerificationExpires || new Date() > user.emailVerificationExpires) {
      return null;
    }
    user.isEmailVerified = true;
    user.emailVerificationToken = null;
    user.emailVerificationExpires = null;
    user.updatedAt = new Date();
    return { ...user };
  }

  async resetEmailVerification(userId: string): Promise<User> {
    const user = this.users.find(u => u.id === userId);
    if (!user) throw new Error("User not found");
    user.isEmailVerified = false;
    user.emailVerificationToken = null;
    user.emailVerificationExpires = null;
    user.updatedAt = new Date();
    return { ...user };
  }

  // Password reset
  async updateUserPasswordResetToken(userId: string, token: string, expires: Date): Promise<User> {
    const user = this.users.find(u => u.id === userId);
    if (!user) throw new Error("User not found");
    user.passwordResetToken = token;
    user.passwordResetExpires = expires;
    user.updatedAt = new Date();
    return { ...user };
  }

  async getUserByPasswordResetToken(token: string): Promise<User | null> {
    const user = this.users.find((u) => u.passwordResetToken === token);
    if (!user || !user.passwordResetExpires || new Date() > user.passwordResetExpires) {
      return null;
    }
    return { ...user };
  }

  async updateUserPassword(userId: string, hashedPassword: string): Promise<User> {
    const user = this.users.find(u => u.id === userId);
    if (!user) throw new Error("User not found");
    user.password = hashedPassword;
    user.passwordResetToken = null;
    user.passwordResetExpires = null;
    user.updatedAt = new Date();
    return { ...user };
  }

  // Admin operations
  async getAllUsers(): Promise<User[]> { return this.users.slice(); }
  async getAllWallets(): Promise<Wallet[]> { return this.wallets.slice(); }
  async getAllInvestments(): Promise<Investment[]> { return this.investments.slice(); }
  async getAllTransactions(): Promise<Transaction[]> { return this.transactions.slice(); }

  async updateUserRole(userId: string, role: string): Promise<User> {
    const user = this.users.find(u => u.id === userId);
    if (!user) throw new Error("User not found");
    user.role = role;
    user.updatedAt = new Date();
    return { ...user };
  }

  async deleteUser(userId: string): Promise<void> {
    const index = this.users.findIndex((u) => u.id === userId);
    if (index > -1) this.users.splice(index, 1);
  }

  async updateWallet(id: string, updates: Partial<Omit<Wallet, 'id' | 'createdAt'>>): Promise<Wallet> {
    const wallet = this.wallets.find((w) => w.id === id);
    if (!wallet) throw new Error("Wallet not found");
    Object.assign(wallet, updates, { updatedAt: new Date() });
    return { ...wallet };
  }

  async deleteWallet(id: string): Promise<void> {
    const index = this.wallets.findIndex((w) => w.id === id);
    if (index > -1) this.wallets.splice(index, 1);
  }

  async updateTransaction(id: string, updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>): Promise<Transaction> {
    const transaction = this.transactions.find((t) => t.id === id);
    if (!transaction) throw new Error("Transaction not found");
    Object.assign(transaction, updates);
    return { ...transaction };
  }

  async deleteTransaction(id: string): Promise<void> {
    const index = this.transactions.findIndex((t) => t.id === id);
    if (index > -1) this.transactions.splice(index, 1);
  }

  async updateInvestmentAdmin(id: string, updates: Partial<Omit<Investment, 'id' | 'createdAt'>>): Promise<Investment> {
    return this.updateInvestment(id, updates);
  }

  async deleteInvestment(id: string): Promise<void> {
    const index = this.investments.findIndex((i) => i.id === id);
    if (index > -1) this.investments.splice(index, 1);
  }
}
