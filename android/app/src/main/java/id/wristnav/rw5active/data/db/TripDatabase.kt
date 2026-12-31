package id.wristnav.rw5active.data.db

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "trip_history")
data class TripEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestampMillis: Long,
    val originName: String,
    val destinationName: String,
    val modeName: String,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val avgSpeedKmh: Int,
    val rerouteCount: Int
)

@Dao
interface TripDao {
    @Query("SELECT * FROM trip_history ORDER BY timestampMillis DESC")
    fun observeAllTrips(): Flow<List<TripEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTrip(trip: TripEntity)

    @Query("DELETE FROM trip_history WHERE id = :tripId")
    suspend fun deleteTrip(tripId: Long)
}

@Database(entities = [TripEntity::class], version = 1, exportSchema = false)
abstract class TripDatabase : RoomDatabase() {
    abstract fun tripDao(): TripDao

    companion object {
        @Volatile private var INSTANCE: TripDatabase? = null

        fun getInstance(context: Context): TripDatabase =
            INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    TripDatabase::class.java,
                    "wrist_navigation.db"
                ).build().also { INSTANCE = it }
            }
    }
}
