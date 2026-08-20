import { Injectable, NotFoundException } from '@nestjs/common';
import { Task, CreateTaskDto, UpdateTaskDto } from './task.interface';

@Injectable()
export class TasksService {
  private tasks: Task[] = [];
  private idCounter = 1;

  findAll(projectId?: string): Task[] {
    if (projectId) {
      return this.tasks.filter((t) => t.projectId === projectId);
    }
    return this.tasks;
  }

  findOne(id: string): Task {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) {
      throw new NotFoundException(`Task with ID ${id} not found`);
    }
    return task;
  }

  findByProject(projectId: string): Task[] {
    return this.tasks.filter((t) => t.projectId === projectId);
  }

  create(createTaskDto: CreateTaskDto): Task {
    const newTask: Task = {
      id: String(this.idCounter++),
      projectId: createTaskDto.projectId,
      title: createTaskDto.title,
      description: createTaskDto.description,
      status: createTaskDto.status || 'todo',
      priority: createTaskDto.priority || 'medium',
      assignee: createTaskDto.assignee,
      dueDate: createTaskDto.dueDate,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.tasks.push(newTask);
    return newTask;
  }

  update(id: string, updateTaskDto: UpdateTaskDto): Task {
    const task = this.findOne(id);
    Object.assign(task, {
      ...updateTaskDto,
      updatedAt: new Date(),
    });
    return task;
  }

  remove(id: string): void {
    const index = this.tasks.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new NotFoundException(`Task with ID ${id} not found`);
    }
    this.tasks.splice(index, 1);
  }
}
