import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

@Injectable()
export class JellyfishService {
  private readonly logger = new Logger(JellyfishService.name);
  private readonly baseURL: string;
  private readonly apiToken: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.baseURL = this.configService.get<string>('JELLYFISH_API_URL');
    this.apiToken = this.configService.get<string>('JELLYFISH_API_TOKEN');
  }

  private getHeaders() {
    return {
      Authorization: `Bearer ${this.apiToken}`,
      'Content-Type': 'application/json',
    };
  }

  async getEngineers(params: Record<string, any> = {}) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/engineers`, {
          headers: this.getHeaders(),
          params,
        }),
      );
      this.logger.log('Engineers fetched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error fetching engineers', error);
    }
  }

  async getMetrics(engineerId: string, params: Record<string, any> = {}) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/engineers/${engineerId}/metrics`, {
          headers: this.getHeaders(),
          params,
        }),
      );
      this.logger.log(`Metrics fetched for engineer ${engineerId}`);
      return response.data;
    } catch (error) {
      this.handleError('Error fetching metrics', error);
    }
  }

  async getTeams(params: Record<string, any> = {}) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/teams`, {
          headers: this.getHeaders(),
          params,
        }),
      );
      this.logger.log('Teams fetched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error fetching teams', error);
    }
  }

  async getPullRequests(params: Record<string, any> = {}) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/pull_requests`, {
          headers: this.getHeaders(),
          params,
        }),
      );
      this.logger.log('Pull requests fetched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error fetching pull requests', error);
    }
  }

  async getDeployments(params: Record<string, any> = {}) {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseURL}/deployments`, {
          headers: this.getHeaders(),
          params,
        }),
      );
      this.logger.log('Deployments fetched successfully');
      return response.data;
    } catch (error) {
      this.handleError('Error fetching deployments', error);
    }
  }

  private handleError(message: string, error: any) {
    if (error instanceof AxiosError) {
      this.logger.error(`${message}: ${error.response?.data || error.message}`);
      throw new Error(`${message}: ${error.response?.data?.message || error.message}`);
    }
    this.logger.error(`${message}: ${error.message}`);
    throw error;
  }
}
