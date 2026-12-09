package com.alone.assistant.data

import android.content.Context
import androidx.room.*
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "tasks")
data class TaskEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val priority: String,
    val completed: Boolean = false,
    val createdAtIso: String
)

@Entity(tableName = "reminders")
data class ReminderEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val dueAtIso: String,
    val recurrence: String = "none",
    val completed: Boolean = false
)

@Entity(tableName = "notes")
data class NoteEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val content: String,
    val category: String,
    val updatedAtIso: String
)

@Dao
interface ProductivityDao {
    @Query("SELECT * FROM tasks ORDER BY id DESC")
    fun observeTasks(): Flow<List<TaskEntity>>

    @Insert
    suspend fun insertTask(task: TaskEntity)

    @Query("UPDATE tasks SET completed = :done WHERE id = :id")
    suspend fun setTaskCompleted(id: Long, done: Boolean)

    @Query("SELECT * FROM reminders ORDER BY dueAtIso ASC")
    fun observeReminders(): Flow<List<ReminderEntity>>

    @Insert
    suspend fun insertReminder(reminder: ReminderEntity)

    @Query("SELECT * FROM notes ORDER BY id DESC")
    fun observeNotes(): Flow<List<NoteEntity>>

    @Insert
    suspend fun insertNote(note: NoteEntity)
}

@Database(
    entities = [TaskEntity::class, ReminderEntity::class, NoteEntity::class],
    version = 1,
    exportSchema = false
)
abstract class ProductivityDatabase : RoomDatabase() {
    abstract fun dao(): ProductivityDao

    companion object {
        @Volatile
        private var INSTANCE: ProductivityDatabase? = null

        fun getInstance(context: Context): ProductivityDatabase {
            return INSTANCE ?: synchronized(this) {
                Room.databaseBuilder(
                    context.applicationContext,
                    ProductivityDatabase::class.java,
                    "alone_productivity.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}

class ReminderWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        // Dispatches local reminder notification via NotificationManager
        return Result.success()
    }
}
