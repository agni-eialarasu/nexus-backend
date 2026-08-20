import { Injectable, NotFoundException } from '@nestjs/common';
import { Project, CreateProjectDto, UpdateProjectDto } from './project.interface';

@Injectable()
export class ProjectsService {
  private projects: Project[] = [];
  private idCounter = 1;

  findAll(): Project[] {
    return this.projects;
  }

  findOne(id: string): Project {
    const project = this.projects.find((p) => p.id === id);
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    return project;
  }

  create(createProjectDto: CreateProjectDto): Project {
    const newProject: Project = {
      id: String(this.idCounter++),
      name: createProjectDto.name,
      description: createProjectDto.description,
      status: createProjectDto.status || 'planning',
      priority: createProjectDto.priority || 'medium',
      startDate: createProjectDto.startDate,
      endDate: createProjectDto.endDate,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.projects.push(newProject);
    return newProject;
  }

  update(id: string, updateProjectDto: UpdateProjectDto): Project {
    const project = this.findOne(id);
    Object.assign(project, {
      ...updateProjectDto,
      updatedAt: new Date(),
    });
    return project;
  }

  remove(id: string): void {
    const index = this.projects.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    this.projects.splice(index, 1);
  }
}
